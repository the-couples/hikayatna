import AVFoundation
import WebKit

/// Voice notes recorded by the app itself (message "hkrec"; postMessage returns a Promise).
///
/// Why not the page's getUserMedia: WebKit opens the microphone in "play and record" with Bluetooth headset input
/// allowed, so with AirPods in, iOS first switches them to their call mode (HFP) — about 2-3 s of nothing before the
/// recording really starts. Here Bluetooth input is not allowed: the iPhone's own microphone (or a wired headset's)
/// records at once, and whatever plays keeps going to the AirPods in their normal (A2DP) mode.
///
///   {op:"start", force?}       -> {ok:true, ms} | {ok:false, err:"denied" | "call" | ...}
///   {op:"stop", cancel:bool}   -> {ok:true, b64, mime:"audio/mp4", dur, parts} | {ok:true, cancelled:true}
///                                 | {ok:false, err:"silent" | "empty" | ...}
///   {op:"log", m}              -> page notes about a recording, written to the same log (Documents/hkpip.log)
/// While it records, the level (0...1) goes to the page ~20 times a second: window.__hkRecLv(v)
///
/// 2026-12-19: all audio-session and recorder work runs on its own queue (the page's animation never waits for
/// setCategory/setActive); if something else changes the audio session while we record, it is put back; a short tail
/// (0.4 s) keeps the last syllable; a note in which the microphone gave no signal at all is not sent (err "silent").
/// 2026-12-20 (Hassan: "a 5-10 s note said 'too short'", "the start of my last note to Leen was cut off"):
/// AVAudioRecorder.record() on a recorder that iOS has stopped (an interruption, the session taken by WebKit's sound)
/// starts the file AGAIN from zero: everything said before was erased and the note's length restarted. Now a note is
/// recorded in PIECES: whenever the recorder has to be restarted, the piece so far is closed and kept, a new piece
/// starts, and at the end the pieces are joined. Nothing already recorded can be lost, and the length is the real one.
/// Every step is written to Documents/hkpip.log ("HKREC …") so a bad note can be explained afterwards.
final class HKRec: NSObject, WKScriptMessageHandlerWithReply {
    static let shared = HKRec()
    weak var webView: WKWebView?
    /// read on the main thread (HKAudioMode.apply leaves the session alone while true); only set on main
    private(set) var active = false
    /// main thread: bumps on every start, so a stop that finishes after a newer start leaves the session to the new note
    private var startSeq = 0
    private let q = DispatchQueue(label: "hk.rec", qos: .userInitiated)
    // ---- only touched on q ----
    private var rec: AVAudioRecorder?
    private var recURL: URL?
    /// closed pieces of the note being recorded (the open one is rec/recURL)
    private var parts: [URL] = []
    private var fileN = 0
    private var meter: DispatchSourceTimer?
    private var peak: Float = -160
    private var fixes = 0
    private var dead = 0
    private var lastFix = Date.distantPast
    private var interrupted = false
    private var noteT0 = Date()
    private static let tail: TimeInterval = 0.4
    /// a stopped note still recording its short tail (q); a new start finishes it at once instead of being lost
    private var pending: (cancel: Bool, seq: Int, reply: ([String: Any]) -> Void)?
    private var pendGen = 0
    /// after a note the microphone stays ready for a few seconds (session on, next recorder prepared), so the next note
    /// starts at once instead of ~0.2-0.7 s later (that much of its start used to be lost)
    private var lingerGen = 0
    private var prepared: (rec: AVAudioRecorder, url: URL)?
    private static let linger: TimeInterval = 5

    private static func log(_ s: String) { CallPip.log("HKREC " + s) }

    override init() {
        super.init()
        // pieces of notes left behind by a crash
        let tmp = FileManager.default.temporaryDirectory
        if let l = try? FileManager.default.contentsOfDirectory(at: tmp, includingPropertiesForKeys: nil) {
            for u in l where u.lastPathComponent.hasPrefix("hkrec") { try? FileManager.default.removeItem(at: u) }
        }
        let nc = NotificationCenter.default
        nc.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: nil) { [weak self] n in
            guard let self = self else { return }
            let raw = n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt ?? 0
            self.q.async { if self.rec != nil { HKRec.log("route change \(raw)") }; self.keepRecording("route \(raw)") }
        }
        nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil) { [weak self] n in
            guard let self = self else { return }
            let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt ?? 0
            let began = raw == AVAudioSession.InterruptionType.began.rawValue
            self.q.async {
                if self.rec != nil { HKRec.log("interruption \(began ? "began" : "ended")") }
                self.interrupted = began
                if !began { self.keepRecording("interruption ended", force: true) }
            }
        }
        nc.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: nil) { [weak self] _ in
            guard let self = self else { return }
            self.q.async { self.interrupted = false; self.keepRecording("media reset", force: true) }
        }
    }

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let body = message.body as? [String: Any] ?? [:]
        switch body["op"] as? String ?? "" {
        case "start": start(force: body["force"] as? Bool ?? false) { replyHandler($0, nil) }
        case "stop": stop(cancel: body["cancel"] as? Bool ?? false) { replyHandler($0, nil) }
        case "log": HKRec.log("page " + String((body["m"] as? String ?? "").prefix(300))); replyHandler(["ok": true], nil)
        #if DEBUG
        case "fix": q.async { self.keepRecording("test", force: true) }; replyHandler(["ok": true], nil)   // simulator test only
        #endif
        default: replyHandler(nil, "unknown op")
        }
    }

    private func permission(_ done: @escaping (Bool) -> Void) {
        if #available(iOS 17.0, *) {
            switch AVAudioApplication.shared.recordPermission {
            case .granted: done(true)
            case .denied: done(false)
            default: AVAudioApplication.requestRecordPermission { ok in DispatchQueue.main.async { done(ok) } }
            }
        } else {
            let s = AVAudioSession.sharedInstance()
            switch s.recordPermission {
            case .granted: done(true)
            case .denied: done(false)
            default: s.requestRecordPermission { ok in DispatchQueue.main.async { done(ok) } }
            }
        }
    }

    /// main thread. A start that comes while the previous note is still recording its tail finishes that note at once
    /// (its own stop gets its sound) and the new one starts right away.
    /// force: the page sees no call (a call flag left over after a call must not block voice notes)
    private func start(force: Bool, _ reply: @escaping ([String: Any]) -> Void) {
        let t0 = Date()
        if HKCall.shared.active || (!force && HKCallKit.shared.managesAudio) {
            HKRec.log("start refused: call active=\(HKCall.shared.active) callkit=\(HKCallKit.shared.managesAudio)")
            reply(["ok": false, "err": "call"]); return
        }
        permission { [weak self] ok in
            guard let self = self else { return }
            guard ok else { HKRec.log("start refused: no permission"); reply(["ok": false, "err": "denied"]); return }
            self.startSeq += 1
            let seq = self.startSeq
            self.active = true   // from now on HKAudioMode leaves the session to us
            self.q.async {
                self.lingerGen += 1
                self.finishPending(keepSession: true)
                if self.rec != nil { HKRec.log("start: already recording"); DispatchQueue.main.async { reply(["ok": true, "ms": 0]) }; return }
                var res = self.begin()
                // the session could not be taken (another sound was just starting/stopping): let it settle and try again
                for i in 1...3 where (res["ok"] as? Bool) != true {
                    Thread.sleep(forTimeInterval: 0.08 * Double(i))
                    res = self.begin()
                }
                if (res["ok"] as? Bool) != true { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
                let ms = Int(Date().timeIntervalSince(t0) * 1000)
                res["ms"] = ms
                HKRec.log("start \((res["ok"] as? Bool) == true ? "ok" : "FAILED \(res["err"] ?? "")") in \(ms) ms input=\(AVAudioSession.sharedInstance().currentRoute.inputs.first?.portType.rawValue ?? "-")")
                DispatchQueue.main.async {
                    if (res["ok"] as? Bool) != true && self.startSeq == seq { self.active = false; HKAudioMode.apply() }
                    reply(res)
                }
            }
        }
    }

    private func configure(_ s: AVAudioSession) throws {
        // no .allowBluetooth (= HFP): AirPods stay in A2DP, so nothing has to switch before recording
        if s.category != .playAndRecord || s.mode != .default
            || !s.categoryOptions.contains(.defaultToSpeaker) {
            try s.setCategory(.playAndRecord, mode: .default, options: [.allowBluetoothA2DP, .defaultToSpeaker])
        }
        try? s.setPreferredInput(nil)
        try? s.setAllowHapticsAndSystemSoundsDuringRecording(true)
        try s.setActive(true)
    }

    /// q — opens a new piece of the note and starts recording into it
    private func openPart() throws {
        if let p = prepared {
            prepared = nil
            if p.rec.record() { rec = p.rec; recURL = p.url; return }
            try? FileManager.default.removeItem(at: p.url)
        }
        let r = try makeRecorder()
        guard r.rec.record() else { throw NSError(domain: "hkrec", code: 1, userInfo: [NSLocalizedDescriptionKey: "record() failed"]) }
        rec = r.rec
        recURL = r.url
    }

    /// q
    private func makeRecorder() throws -> (rec: AVAudioRecorder, url: URL) {
        fileN += 1
        let u = FileManager.default.temporaryDirectory.appendingPathComponent("hkrec-\(fileN).m4a")
        try? FileManager.default.removeItem(at: u)
        let r = try AVAudioRecorder(url: u, settings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 1,
            AVEncoderBitRateKey: 48000, AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue])
        r.isMeteringEnabled = true
        r.prepareToRecord()
        return (r, u)
    }

    /// main thread — a call is starting: the session is the call's now; drop the ready recorder (a note being recorded
    /// was already stopped by the page)
    func callStarting() {
        q.async {
            self.lingerGen += 1
            if let p = self.prepared { p.rec.deleteRecording(); try? FileManager.default.removeItem(at: p.url); self.prepared = nil }
            let idle = self.rec == nil && self.meter == nil
            DispatchQueue.main.async { if idle { self.active = false } }
        }
    }

    /// q — keeps the microphone ready after a note; switches the session off when no new note came in time.
    /// A call may have started meanwhile: then the session is the call's and is left alone.
    private func lingerThenRelease(seq: Int) {
        lingerGen += 1
        let g = lingerGen
        if prepared == nil, let p = try? makeRecorder() { prepared = p }
        q.asyncAfter(deadline: .now() + HKRec.linger) { [weak self] in
            guard let self = self, self.lingerGen == g, self.rec == nil, self.meter == nil else { return }
            DispatchQueue.main.async {
                let call = HKCall.shared.active || HKCallKit.shared.managesAudio
                self.q.async {
                    guard self.lingerGen == g, self.rec == nil, self.meter == nil else { return }
                    if let p = self.prepared { p.rec.deleteRecording(); try? FileManager.default.removeItem(at: p.url); self.prepared = nil }
                    if !call { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
                    DispatchQueue.main.async { if self.startSeq == seq { self.active = false; HKAudioMode.apply() } }
                }
            }
        }
    }

    /// q — closes the open piece and keeps it (unless it holds nothing)
    private func closePart() {
        guard let r = rec, let u = recURL else { return }
        r.stop()
        rec = nil; recURL = nil
        let d = HKRec.seconds(u)
        if d > 0.05 { parts.append(u) } else { try? FileManager.default.removeItem(at: u) }
    }

    private static func seconds(_ u: URL) -> Double {
        let s = CMTimeGetSeconds(AVURLAsset(url: u).duration)
        return s.isFinite && s > 0 ? s : 0
    }

    /// q
    private func begin() -> [String: Any] {
        let s = AVAudioSession.sharedInstance()
        let b0 = Date()
        do {
            try configure(s)
            let b1 = Date()
            parts.forEach { try? FileManager.default.removeItem(at: $0) }
            parts = []
            try openPart()
            HKRec.log(String(format: "begin session %.0f ms, recorder %.0f ms", b1.timeIntervalSince(b0) * 1000, Date().timeIntervalSince(b1) * 1000))
            peak = -160
            fixes = 0
            interrupted = false
            lastFix = Date.distantPast
            noteT0 = Date()
            dead = -10   // the first ~0.5 s may read as silence while the hardware starts
            let t = DispatchSource.makeTimerSource(queue: q)
            t.schedule(deadline: .now() + 0.05, repeating: 0.05)
            t.setEventHandler { [weak self] in self?.level() }
            t.resume()
            meter = t
            return ["ok": true]
        } catch {
            HKRec.log("start error \(error)")
            cleanup(deactivate: false)
            return ["ok": false, "err": String(describing: error)]
        }
    }

    /// q — the recorder was stopped or the session taken away while we record: keep what was recorded (close that
    /// piece), put the session back and go on in a new piece
    private func keepRecording(_ why: String, force: Bool = false) {
        guard let r = rec else { return }
        let s = AVAudioSession.sharedInstance()
        let wrong = s.category != .playAndRecord || s.currentRoute.inputs.isEmpty
        if !force && !wrong && r.isRecording { return }
        if interrupted { return }                         // a call / Siri has the microphone: wait for it to end
        guard fixes < 40, Date().timeIntervalSince(lastFix) > 0.25 else { return }
        fixes += 1
        lastFix = Date()
        let at = Date().timeIntervalSince(noteT0)
        HKRec.log(String(format: "fix (%@) at %.1fs cat=%@ rec=%d parts=%d", why, at, s.category.rawValue, r.isRecording ? 1 : 0, parts.count + 1))
        closePart()
        do { try configure(s); try openPart() } catch {
            HKRec.log("fix error \(error)")
            // no recorder now: the meter tries again in a moment
            rec = nil; recURL = nil
            retryOpen()
        }
    }

    /// q — the session could not be taken back yet: keep trying for a few seconds (the note stays open)
    private var reopenTries = 0
    private func retryOpen() {
        reopenTries += 1
        guard reopenTries <= 20 else { HKRec.log("gave up reopening"); return }
        q.asyncAfter(deadline: .now() + 0.25) { [weak self] in
            guard let self = self, self.rec == nil, self.meter != nil, self.pending == nil else { return }
            do { try self.configure(AVAudioSession.sharedInstance()); try self.openPart(); self.reopenTries = 0; HKRec.log("reopened") }
            catch { self.retryOpen() }
        }
    }

    /// q
    private func level() {
        guard let r = rec else { return }
        if !r.isRecording || AVAudioSession.sharedInstance().category != .playAndRecord { keepRecording("meter"); return }
        r.updateMeters()
        let pk = r.peakPower(forChannel: 0), avg = r.averagePower(forChannel: 0)
        peak = max(peak, pk)
        // no sound at all from the microphone: the session was taken away under us
        if pk <= -120 { dead += 1 } else { dead = 0 }
        if dead >= 6 { dead = -10; keepRecording("no input", force: true); return }
        let amp = pow(10, Double(avg) / 20)
        let js = "window.__hkRecLv&&window.__hkRecLv(\(String(format: "%.4f", amp)))"
        DispatchQueue.main.async { [weak self] in self?.webView?.evaluateJavaScript(js, completionHandler: nil) }
    }

    /// main thread
    private func stop(cancel: Bool, _ reply: @escaping ([String: Any]) -> Void) {
        let seq = startSeq
        q.async {
            self.finishPending(keepSession: true)
            guard self.rec != nil || !self.parts.isEmpty || self.meter != nil else {
                HKRec.log("stop: not recording")
                DispatchQueue.main.async {
                    if self.startSeq == seq { self.active = false; HKAudioMode.apply() }
                    reply(["ok": false, "err": "not recording"])
                }
                return
            }
            self.pendGen += 1
            let g = self.pendGen
            self.pending = (cancel, seq, reply)
            if cancel { self.finishPending(keepSession: false); return }
            self.q.asyncAfter(deadline: .now() + HKRec.tail) { if self.pendGen == g { self.finishPending(keepSession: false) } }
        }
    }

    /// q — ends the stopped note and answers its stop. keepSession: a new note starts right now (no switching the audio
    /// session off and on again in between)
    private func finishPending(keepSession: Bool) {
        guard let p = pending else { return }
        pending = nil
        pendGen += 1
        let res = end(cancel: p.cancel, deactivate: false)
        // back to how the app was (the user's music comes back, page sounds mix again) a few seconds later
        if !keepSession { lingerThenRelease(seq: p.seq) }
        DispatchQueue.main.async { p.reply(res) }
    }

    /// q — closes the note; its pieces are joined into one file (the join runs while a new note may already record)
    private func end(cancel: Bool, deactivate: Bool = true) -> [String: Any] {
        meter?.cancel(); meter = nil
        closePart()
        let pk = peak, fx = fixes, held = Date().timeIntervalSince(noteT0)
        let ps = parts
        parts = []
        reopenTries = 0
        if deactivate { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
        let drop = { ps.forEach { try? FileManager.default.removeItem(at: $0) } }
        if cancel { drop(); HKRec.log("cancelled"); return ["ok": true, "cancelled": true] }
        // a working microphone never stays at the floor (a quiet room is still around -50 dB)
        if pk <= -100 { drop(); HKRec.log(String(format: "stop: no signal (peak %.0f dB, held %.1fs)", pk, held)); return ["ok": false, "err": "silent"] }
        if ps.isEmpty { HKRec.log(String(format: "stop: empty (held %.1fs)", held)); return ["ok": false, "err": "empty"] }
        let total = ps.reduce(0) { $0 + HKRec.seconds($1) }
        let file: URL? = ps.count == 1 ? ps[0] : HKRec.join(ps)
        defer { drop(); if let f = file, ps.count > 1 { try? FileManager.default.removeItem(at: f) } }
        guard let f = file, let d = try? Data(contentsOf: f), !d.isEmpty else {
            HKRec.log("stop: join failed parts=\(ps.count)"); return ["ok": false, "err": "empty"] }
        HKRec.log(String(format: "stop %.1fs (held %.1fs) %d bytes peak %.0f dB fixes %d parts %d", total, held, d.count, pk, fx, ps.count))
        return ["ok": true, "b64": d.base64EncodedString(), "mime": "audio/mp4", "dur": total, "parts": ps.count]
    }

    /// q — joins the pieces of a note into one .m4a (waits for the export; only when a note had to be restarted)
    private static func join(_ ps: [URL]) -> URL? {
        let comp = AVMutableComposition()
        guard let tr = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else { return nil }
        var at = CMTime.zero
        for u in ps {
            let a = AVURLAsset(url: u)
            guard let src = a.tracks(withMediaType: .audio).first else { continue }
            let range = CMTimeRange(start: .zero, duration: a.duration)
            do { try tr.insertTimeRange(range, of: src, at: at); at = CMTimeAdd(at, a.duration) } catch { HKRec.log("join insert \(error)") }
        }
        let out = FileManager.default.temporaryDirectory.appendingPathComponent("hkrec-join-\(UUID().uuidString).m4a")
        guard let ex = AVAssetExportSession(asset: comp, presetName: AVAssetExportPresetAppleM4A) else { return nil }
        ex.outputURL = out
        ex.outputFileType = .m4a
        let done = DispatchSemaphore(value: 0)
        ex.exportAsynchronously { done.signal() }
        if done.wait(timeout: .now() + 8) == .timedOut { ex.cancelExport(); HKRec.log("join timed out"); return nil }
        if ex.status != .completed { HKRec.log("join failed \(String(describing: ex.error))"); return nil }
        return out
    }

    /// q
    private func cleanup(deactivate: Bool = true) {
        meter?.cancel(); meter = nil
        rec?.stop(); rec = nil
        if let u = recURL { try? FileManager.default.removeItem(at: u) }
        recURL = nil
        parts.forEach { try? FileManager.default.removeItem(at: $0) }
        parts = []
        if deactivate { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
    }
}

/// Voice notes played while a call is on, in the iPhone app (message "hkplay"; postMessage returns a Promise).
/// Played by the page instead, WebKit's own audio session (a separate one, not mixable) interrupted the call's session:
/// the microphone stopped and the partner no longer heard the user, even after the note ended. Here AVAudioPlayer plays
/// the note inside the call's own audio (like WhatsApp), through the call's speaker / earpiece / headphones.
///   {op:"load", id, src}  -> {ok, dur}   src: a data: URL, a file of the app (capacitor://…/_capacitor_file_/…) or https
///   {op:"play", id, at, rate} -> {ok}   {op:"pause"|"seek"|"rate"|"drop", id, at?, rate?} -> {ok}
/// When a note reaches its end: window.__hkPlayEnd(id).
final class HKPlay: NSObject, WKScriptMessageHandlerWithReply, AVAudioPlayerDelegate {
    static let shared = HKPlay()
    weak var webView: WKWebView?
    private var players: [String: AVAudioPlayer] = [:]

    private func drop(_ id: String) { if let p = players[id] { p.delegate = nil; p.stop() }; players[id] = nil }
    private static func rate(_ v: Any?) -> Float { Float(max(0.5, min((v as? Double) ?? 1, 2))) }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        let b = message.body as? [String: Any] ?? [:]
        let op = b["op"] as? String ?? ""
        let id = String((b["id"] as? String ?? "").filter { $0.isLetter || $0.isNumber }.prefix(40))
        switch op {
        case "load":
            for k in players.keys where k != id { drop(k) }
            Self.bytes(b["src"] as? String ?? "") { [weak self] d in
                DispatchQueue.main.async {
                    guard let self = self, let d = d, let p = try? AVAudioPlayer(data: d) else { replyHandler(["ok": false, "err": "load"], nil); return }
                    p.enableRate = true
                    p.delegate = self
                    p.prepareToPlay()
                    self.drop(id)
                    self.players[id] = p
                    replyHandler(["ok": true, "dur": p.duration], nil)
                }
            }
        case "play":
            guard let p = players[id] else { replyHandler(["ok": false], nil); return }
            if let at = b["at"] as? Double { p.currentTime = max(0, min(at, p.duration)) }
            p.rate = Self.rate(b["rate"])
            replyHandler(["ok": p.play()], nil)
        case "pause":
            players[id]?.pause(); replyHandler(["ok": true], nil)
        case "seek":
            if let p = players[id], let at = b["at"] as? Double { p.currentTime = max(0, min(at, p.duration)) }
            replyHandler(["ok": true], nil)
        case "rate":
            players[id]?.rate = Self.rate(b["rate"]); replyHandler(["ok": true], nil)
        case "drop":
            drop(id); replyHandler(["ok": true], nil)
        default:
            replyHandler(["ok": false], nil)
        }
    }

    private static func bytes(_ src: String, _ cb: @escaping (Data?) -> Void) {
        if src.hasPrefix("data:"), let c = src.firstIndex(of: ",") {
            let head = src[..<c], body = String(src[src.index(after: c)...])
            DispatchQueue.global(qos: .userInitiated).async {
                cb(head.hasSuffix(";base64") ? Data(base64Encoded: body, options: .ignoreUnknownCharacters) : body.removingPercentEncoding?.data(using: .utf8))
            }
            return
        }
        if let r = src.range(of: "/_capacitor_file_") {
            let path = String(src[r.upperBound...]).removingPercentEncoding ?? ""
            DispatchQueue.global(qos: .userInitiated).async { cb(FileManager.default.contents(atPath: path)) }
            return
        }
        guard let u = URL(string: src), u.scheme == "https" else { cb(nil); return }
        URLSession.shared.dataTask(with: u) { d, r, _ in cb((r as? HTTPURLResponse)?.statusCode == 200 ? d : nil) }.resume()
    }

    func audioPlayerDidFinishPlaying(_ p: AVAudioPlayer, successfully flag: Bool) {
        guard let id = players.first(where: { $0.value === p })?.key else { return }
        webView?.evaluateJavaScript("window.__hkPlayEnd&&window.__hkPlayEnd('\(id)')", completionHandler: nil)
    }
}
