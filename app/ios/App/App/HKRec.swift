import AVFoundation
import WebKit

/// Voice notes recorded by the app itself (message "hkrec"; postMessage returns a Promise).
///
/// Why not the page's getUserMedia: WebKit opens the microphone in "play and record" with Bluetooth headset input
/// allowed, so with AirPods in, iOS first switches them to their call mode (HFP) — about 2-3 s of nothing before the
/// recording really starts. Here Bluetooth input is not allowed: the iPhone's own microphone (or a wired headset's)
/// records at once, and whatever plays keeps going to the AirPods in their normal (A2DP) mode.
///
///   {op:"start"}               -> {ok:true} | {ok:false, err:"denied" | "call" | ...}
///   {op:"stop", cancel:bool}   -> {ok:true, b64, mime:"audio/mp4", dur} | {ok:true, cancelled:true}
///                                 | {ok:false, err:"silent" | "empty" | ...}
/// While it records, the level (0...1) goes to the page ~20 times a second: window.__hkRecLv(v)
///
/// 2026-12-19 (Hassan: button lags on press, some notes arrive empty, some lose their last word):
/// - all audio-session and recorder work runs on its own queue, so the main thread (and the page's animation)
///   never waits for setCategory/setActive;
/// - if anything else changes the audio session while we record (a sound in the page, WebKit, an interruption),
///   the session is put back to play-and-record and the recorder carries on (that was the "empty" notes);
/// - if the microphone stops delivering sound (a real one never reads below -120 dB, even in a silent room) for 0.3 s,
///   the session is re-activated and the recorder restarted into the same file;
/// - stop keeps recording a short tail (0.4 s) so the last syllable isn't cut, and the real duration is returned;
/// - a note in which the microphone gave no signal at all is not sent (err "silent").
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
    private var meter: DispatchSourceTimer?
    private var peak: Float = -160
    private var fixes = 0
    private var dead = 0
    private let url = FileManager.default.temporaryDirectory.appendingPathComponent("hkrec.m4a")
    private static let tail: TimeInterval = 0.4
    /// a stopped note still recording its short tail (q); a new start finishes it at once instead of being lost
    private var pending: (cancel: Bool, seq: Int, reply: ([String: Any]) -> Void)?
    private var pendGen = 0

    override init() {
        super.init()
        let nc = NotificationCenter.default
        nc.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: nil) { [weak self] n in
            guard let self = self else { return }
            let raw = n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt ?? 0
            self.q.async { self.keepRecording("route \(raw)") }
        }
        nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil) { [weak self] n in
            guard let self = self else { return }
            let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt ?? 0
            // began: nothing can record now; ended: carry on
            if raw == AVAudioSession.InterruptionType.ended.rawValue { self.q.async { self.keepRecording("interruption ended") } }
        }
        nc.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: nil) { [weak self] _ in
            guard let self = self else { return }
            self.q.async { self.keepRecording("media reset") }
        }
    }

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let body = message.body as? [String: Any] ?? [:]
        switch body["op"] as? String ?? "" {
        case "start": start { replyHandler($0, nil) }
        case "stop": stop(cancel: body["cancel"] as? Bool ?? false) { replyHandler($0, nil) }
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

    /// main thread
    /// 2026-12-20 (Hassan: notes sent back to back got lost, the mic button stuck): a start that came while the previous
    /// note was still recording its tail used to answer "ok" without recording anything, and that note was never sent.
    /// Now the previous note is finished at once (its own stop gets its sound) and the new one starts right away.
    private func start(_ reply: @escaping ([String: Any]) -> Void) {
        if HKCall.shared.active || HKCallKit.shared.managesAudio { reply(["ok": false, "err": "call"]); return }
        permission { [weak self] ok in
            guard let self = self else { return }
            guard ok else { reply(["ok": false, "err": "denied"]); return }
            self.startSeq += 1
            let seq = self.startSeq
            self.active = true   // from now on HKAudioMode leaves the session to us
            self.q.async {
                self.finishPending(keepSession: true)
                if self.rec != nil { DispatchQueue.main.async { reply(["ok": true]) }; return }   // already recording
                let res = self.begin()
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
        try s.setActive(true)
    }

    /// q
    private func begin() -> [String: Any] {
        let s = AVAudioSession.sharedInstance()
        do {
            try configure(s)
            try? FileManager.default.removeItem(at: url)
            let r = try AVAudioRecorder(url: url, settings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 1,
                AVEncoderBitRateKey: 48000, AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue])
            r.isMeteringEnabled = true
            r.prepareToRecord()
            guard r.record() else { throw NSError(domain: "hkrec", code: 1, userInfo: [NSLocalizedDescriptionKey: "record() failed"]) }
            rec = r
            peak = -160
            fixes = 0
            dead = -10   // the first ~0.5 s may read as silence while the hardware starts
            let t = DispatchSource.makeTimerSource(queue: q)
            t.schedule(deadline: .now() + 0.05, repeating: 0.05)
            t.setEventHandler { [weak self] in self?.level() }
            t.resume()
            meter = t
            NSLog("HKREC start input=%@", s.currentRoute.inputs.first?.portType.rawValue ?? "-")
            return ["ok": true]
        } catch {
            NSLog("HKREC start error %@", String(describing: error))
            cleanup()
            return ["ok": false, "err": String(describing: error)]
        }
    }

    /// q — something changed the audio session while we record: put it back and keep recording into the same file
    private func keepRecording(_ why: String, force: Bool = false) {
        guard let r = rec else { return }
        let s = AVAudioSession.sharedInstance()
        let wrong = s.category != .playAndRecord || s.currentRoute.inputs.isEmpty
        if !force && !wrong && r.isRecording { return }
        guard fixes < 40 else { return }
        fixes += 1
        NSLog("HKREC fix (%@) cat=%@ rec=%d", why, s.category.rawValue, r.isRecording ? 1 : 0)
        if r.isRecording { r.pause() }
        do { try configure(s) } catch { NSLog("HKREC fix error %@", String(describing: error)) }
        if !r.record() { NSLog("HKREC fix: record() failed") }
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
            guard self.rec != nil else {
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
        let res = end(cancel: p.cancel, deactivate: !keepSession)
        DispatchQueue.main.async {
            if !keepSession && self.startSeq == p.seq {
                self.active = false
                HKAudioMode.apply()   // back to how the app was: the user's music comes back, page sounds mix again
            }
            p.reply(res)
        }
    }

    /// q
    private func end(cancel: Bool, deactivate: Bool = true) -> [String: Any] {
        guard let r = rec else { cleanup(deactivate: deactivate); return ["ok": false, "err": "not recording"] }
        let dur = r.currentTime
        let pk = peak
        r.stop()
        cleanup(deactivate: deactivate)
        defer { try? FileManager.default.removeItem(at: url) }
        if cancel { return ["ok": true, "cancelled": true] }
        // a working microphone never stays at the floor (a quiet room is still around -50 dB)
        if pk <= -100 { NSLog("HKREC stop: no signal (peak %.0f dB)", pk); return ["ok": false, "err": "silent"] }
        guard let d = try? Data(contentsOf: url), !d.isEmpty else { return ["ok": false, "err": "empty"] }
        NSLog("HKREC stop %.1fs %d bytes peak %.0f dB fixes %d", dur, d.count, pk, fixes)
        return ["ok": true, "b64": d.base64EncodedString(), "mime": "audio/mp4", "dur": dur]
    }

    /// q
    private func cleanup(deactivate: Bool = true) {
        meter?.cancel(); meter = nil
        rec = nil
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
