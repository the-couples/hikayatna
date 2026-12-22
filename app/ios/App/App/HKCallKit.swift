import UIKit
import CallKit
import PushKit
import AVFoundation
import WebRTC

/// Incoming calls ring like a phone call (2026-12-11): the iPhone's own full-screen call screen with Answer / Decline,
/// also when the app is closed or the phone is locked.
///
/// How it fits together:
/// - PushKit gives this phone a VoIP address (token). native.js saves it next to the FCM address in
///   couples/{cid}/push/{role} (fields voip, venv). When the partner calls, the push worker sends a VoIP push
///   straight to Apple (APNs) with {hk: {cid, name, video, t}}; iOS wakes / launches the app for it.
/// - Every VoIP push is reported to CallKit at once (Apple's rule: otherwise iOS kills the app and stops VoIP pushes).
/// - Answer / Decline / hang-up from the system screen work without the page (it may be asleep or not loaded):
///   the call document couples/{cid}/chatmeta/call is read and written here through Firestore's REST API, signed in
///   with the user's Firebase refresh token (the page hands it over, op "ready"), and the call's media runs in HKCall.
///   When the page is there (or later, when the user opens the app) it takes the running call over ("adopt").
/// - When the app is in front and the page already shows the call, Answer just presses the page's own Accept.
/// The page talks to this class through the "hkck" message handler; events go to window.__hkCK(e).
final class HKCallKit: NSObject {
    static let shared = HKCallKit()

    private static let pushURL = "https://hikayatna-push.hmasri2016.workers.dev"
    private static let stun: [[String: Any]] = [["urls": ["stun:stun.cloudflare.com:3478"]], ["urls": ["stun:stun.l.google.com:19302"]]]

    /// the call CallKit knows about (one at a time: a couple has one call)
    private final class Ring {
        let uuid = UUID()
        let cid: String
        var name: String
        var from: String
        var video: Bool
        let t: Double
        var answered = false
        /// the page answers / answered it itself (its own Accept, or the app was in front)
        var byPage = false
        /// answered here (signalling over REST), the page adopts it when it can
        var native = false
        var cam = false
        var connectedAt: Double = 0
        var ended = false
        var timers: [Timer] = []
        init(cid: String, name: String, from: String, video: Bool, t: Double) {
            self.cid = cid; self.name = name; self.from = from; self.video = video; self.t = t
        }
        func stopTimers() { timers.forEach { $0.invalidate() }; timers = [] }
    }

    private struct Auth: Codable, Equatable {
        var rt: String
        var key: String
        var project: String
        var base: String
        var me: String
    }

    private var iceHot: (t: Date, me: String, base: String, list: [[String: Any]])?
    private var registry: PKPushRegistry?
    private var provider: CXProvider?
    private let controller = CXCallController()
    private var cur: Ring?
    /// the page reported it shows this call (it saw the ringing call document)
    private var pageCid = ""
    private var auth: Auth?
    private var idTok = ""
    private var idExp = Date.distantPast
    private(set) var voipToken = ""
    /// CallKit has activated the audio session for the call
    private(set) var audioOn = false

    /// A CallKit call is ringing or running: CallKit activates / deactivates the audio session, not WebRTC or the page.
    var managesAudio: Bool { cur.map { !$0.ended } ?? false }

    /// sandbox (Xcode / development-signed builds) or production (TestFlight / App Store): App Store builds carry no
    /// embedded.mobileprovision; other builds say it in their profile's aps-environment
    static let apnsEnv: String = {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let s = String(data: data, encoding: .isoLatin1) else { return "prod" }
        guard let k = s.range(of: "<key>aps-environment</key>") else { return "dev" }
        let rest = s[k.upperBound...]
        guard let a = rest.range(of: "<string>"), let b = rest.range(of: "</string>", range: a.upperBound..<rest.endIndex) else { return "dev" }
        return rest[a.upperBound..<b.lowerBound] == "production" ? "prod" : "dev"
    }()

    // MARK: start (AppDelegate, at launch: a VoIP push that launched the app is delivered only after this)

    func start() {
        guard registry == nil else { return }
        voipToken = UserDefaults.standard.string(forKey: "hk.voip") ?? ""
        if let d = Self.kcGet(), let a = try? JSONDecoder().decode(Auth.self, from: d) { auth = a }
        let cfg = CXProviderConfiguration()
        cfg.supportsVideo = true
        cfg.maximumCallGroups = 1
        cfg.maximumCallsPerCallGroup = 1
        cfg.supportedHandleTypes = [.generic]
        // tapping a call in the Phone app's Recents could not call back: keep them out of it
        cfg.includesCallsInRecents = false
        // the app's own ringtone (in the app bundle, 29.5 s, loops)
        cfg.ringtoneSound = "ring.caf"
        cfg.iconTemplateImageData = Self.heartIcon()
        let p = CXProvider(configuration: cfg)
        p.setDelegate(self, queue: nil)
        provider = p
        let r = PKPushRegistry(queue: .main)
        r.delegate = self
        r.desiredPushTypes = [.voIP]
        registry = r
        CallPip.log("HKCK start env=\(Self.apnsEnv) token=\(voipToken.isEmpty ? "none" : "saved") auth=\(auth != nil)")
    }

    /// small heart for the call screen's app button (a template: only its shape counts)
    private static func heartIcon() -> Data? {
        let s: CGFloat = 40
        let img = UIGraphicsImageRenderer(size: CGSize(width: s, height: s)).image { _ in
            let p = UIBezierPath()
            p.move(to: CGPoint(x: 20, y: 34))
            p.addCurve(to: CGPoint(x: 4, y: 14), controlPoint1: CGPoint(x: 12, y: 28), controlPoint2: CGPoint(x: 4, y: 22))
            p.addCurve(to: CGPoint(x: 20, y: 10), controlPoint1: CGPoint(x: 4, y: 5), controlPoint2: CGPoint(x: 16, y: 3))
            p.addCurve(to: CGPoint(x: 36, y: 14), controlPoint1: CGPoint(x: 24, y: 3), controlPoint2: CGPoint(x: 36, y: 5))
            p.addCurve(to: CGPoint(x: 20, y: 34), controlPoint1: CGPoint(x: 36, y: 22), controlPoint2: CGPoint(x: 28, y: 28))
            p.close()
            UIColor.black.setFill()
            p.fill()
        }
        return img.pngData()
    }

    // MARK: page messages ("hkck")

    func handle(_ b: [String: Any]) {
        switch b["op"] as? String ?? "" {
        case "tok": sendToken()
        case "ready": pageReady(b)
        case "ring": pageRing(b)
        case "answered": pageAnswered(b["cid"] as? String ?? "")
        case "end": pageEnded(b["cid"] as? String ?? "")
        case "sync": HKCall.shared.resync()
        case "video": // the voice call became a video call: the system's call screen shows it as one
            if let c = cur, !c.ended, c.cid == b["cid"] as? String ?? "", !c.video { c.video = true; provider?.reportCall(with: c.uuid, updated: update(c)) }
        default: break
        }
    }

    private func js(_ e: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: e), let s = String(data: d, encoding: .utf8) else { return }
        let code = "window.__hkCK&&window.__hkCK(\(s))"
        DispatchQueue.main.async { HKCall.shared.webView?.evaluateJavaScript(code, completionHandler: nil) }
    }

    private func sendToken() {
        guard !voipToken.isEmpty else { return }
        let code = "window.__hkVoip&&window.__hkVoip(\"\(voipToken)\",\"\(Self.apnsEnv)\")"
        DispatchQueue.main.async { HKCall.shared.webView?.evaluateJavaScript(code, completionHandler: nil) }
    }

    /// the page is signed in and knows its couple: keep what is needed to answer / decline without it
    private func pageReady(_ b: [String: Any]) {
        let a = Auth(rt: b["rt"] as? String ?? "", key: b["key"] as? String ?? "", project: b["project"] as? String ?? "",
                     base: b["base"] as? String ?? "", me: b["me"] as? String ?? "")
        if !a.rt.isEmpty, !a.key.isEmpty, !a.project.isEmpty, a.base.hasPrefix("couples/"), !a.me.isEmpty, a != auth {
            if auth?.rt != a.rt { idTok = ""; idExp = .distantPast }
            auth = a
            if let d = try? JSONEncoder().encode(a) { Self.kcSet(d) }
            CallPip.log("HKCK auth saved me=\(a.me)")
        }
        sendToken()
        if let c = cur, !c.ended, c.native { sendAdopt(c) }
    }

    /// the page sees a ringing call for this phone
    private func pageRing(_ b: [String: Any]) {
        let cid = b["cid"] as? String ?? ""
        guard !cid.isEmpty else { return }
        pageCid = cid
        if let c = cur, !c.ended, c.cid == cid {
            if c.native { sendAdopt(c) } else { js(["t": "ringed", "cid": cid, "ck": true]) }
            return
        }
        let name = b["name"] as? String ?? "", from = b["from"] as? String ?? "", video = b["video"] as? Bool ?? false
        let t = (b["t"] as? NSNumber)?.doubleValue ?? 0
        // the VoIP push normally arrives at about the same time: give it a moment so the call is reported once
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in
            guard let self = self, self.pageCid == cid else { return }
            if let c = self.cur, !c.ended, c.cid == cid { self.js(["t": "ringed", "cid": cid, "ck": true]); return }
            self.report(cid: cid, name: name, from: from, video: video, t: t) { ok in
                self.js(["t": "ringed", "cid": cid, "ck": ok])
            }
        }
    }

    /// the user pressed Accept on the page: tell CallKit (it then activates the call's audio)
    private func pageAnswered(_ cid: String) {
        guard let c = cur, !c.ended, c.cid == cid, !c.answered else { return }
        c.byPage = true
        controller.request(CXTransaction(action: CXAnswerCallAction(call: c.uuid))) { err in
            guard let err = err else { return }
            DispatchQueue.main.async {
                CallPip.log("HKCK page answer error \(err)")
                guard self.cur === c, !c.ended else { return }
                self.finish(c, reason: .failed)
                HKCall.shared.audioWithoutCallKit()
            }
        }
    }

    /// the page's call ended (hang-up, decline, the partner hung up / cancelled)
    private func pageEnded(_ cid: String) {
        if pageCid == cid { pageCid = "" }
        guard let c = cur, !c.ended, c.cid == cid else { return }
        finish(c, reason: c.answered ? .remoteEnded : .declinedElsewhere)
    }

    private func sendAdopt(_ c: Ring) {
        js(["t": "adopt", "cid": c.cid, "from": c.from, "video": c.video, "cam": c.cam, "t0": c.connectedAt])
    }

    // MARK: CallKit

    private func update(_ c: Ring) -> CXCallUpdate {
        let u = CXCallUpdate()
        let nm = c.name.isEmpty ? "حكايتنا" : c.name
        u.remoteHandle = CXHandle(type: .generic, value: nm)
        u.localizedCallerName = nm
        u.hasVideo = c.video
        u.supportsHolding = false
        u.supportsGrouping = false
        u.supportsUngrouping = false
        u.supportsDTMF = false
        return u
    }

    /// Shows the system's incoming call screen. Must run for every VoIP push, before the push's completion.
    private func report(cid: String, name: String, from: String, video: Bool, t: Double, done: @escaping (Bool) -> Void) {
        guard let p = provider else { done(false); return }
        if let c = cur, !c.ended {
            if c.cid == cid {
                // the same call again (repeated push, or the page reported it first): report it again as the push rule
                // asks; CallKit refuses it as a duplicate and keeps ringing the first one
                p.reportNewIncomingCall(with: c.uuid, update: update(c)) { _ in DispatchQueue.main.async { done(true) } }
                return
            }
            if c.answered {
                // already in a call: report the new one (the rule) and end it at once
                let x = Ring(cid: cid, name: name, from: from, video: video, t: t)
                p.reportNewIncomingCall(with: x.uuid, update: update(x)) { err in
                    if err == nil { p.reportCall(with: x.uuid, endedAt: nil, reason: .unanswered) }
                    DispatchQueue.main.async { done(false) }
                }
                return
            }
            finish(c, reason: .remoteEnded)
        }
        let c = Ring(cid: cid, name: name, from: from, video: video, t: t)
        cur = c
        CallPip.log("HKCK report cid=\(cid) video=\(video) age=\(t > 0 ? Int(Date().timeIntervalSince1970 - t / 1000) : -1)s")
        p.reportNewIncomingCall(with: c.uuid, update: update(c)) { err in
            DispatchQueue.main.async {
                if let err = err {
                    // e.g. Do Not Disturb / Focus filtered it: the page (if open) rings by itself
                    CallPip.log("HKCK report failed \(err)")
                    if self.cur === c { self.cur = nil }
                    done(false); return
                }
                // an old push (the phone was offline): the call is long over
                let now = Date().timeIntervalSince1970 * 1000
                if t > 0 && now - t > 60_000 { self.finish(c, reason: .unanswered); done(false); return }
                self.ringing(c)
                done(true)
            }
        }
    }

    /// while ringing: tell the caller it rings, stop when the caller hangs up, give up after 50 s
    private func ringing(_ c: Ring) {
        iceServers { _ in }
        patch(["rung": .i(Int64(Date().timeIntervalSince1970 * 1000))], mask: ["rung"], expectCid: c.cid, nil)
        c.timers.append(Timer.scheduledTimer(withTimeInterval: 50, repeats: false) { [weak self] _ in
            guard let self = self, self.cur === c, !c.answered, !c.ended else { return }
            self.finish(c, reason: .unanswered)
        })
        c.timers.append(Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] tm in
            guard let self = self, self.cur === c, !c.answered, !c.ended else { tm.invalidate(); return }
            self.getCall { d in
                guard let d = d, self.cur === c, !c.answered, !c.ended else { return }
                if d["cid"] as? String != c.cid || d["state"] as? String != "ringing" {
                    CallPip.log("HKCK caller stopped state=\(d["state"] as? String ?? "?")")
                    self.finish(c, reason: .remoteEnded)
                }
            }
        })
    }

    /// the call is over: close the system call screen (reason only changes the wording iOS may show)
    private func finish(_ c: Ring, reason: CXCallEndedReason?) {
        guard !c.ended else { return }
        c.ended = true
        c.stopTimers()
        if let r = reason { provider?.reportCall(with: c.uuid, endedAt: nil, reason: r) }
        if cur === c { cur = nil }
        CallPip.log("HKCK finish cid=\(c.cid) reason=\(reason.map { "\($0.rawValue)" } ?? "user")")
    }

    // MARK: calls from HKCall

    /// the call's media stopped (hang-up on the page, the partner left, the connection died)
    func mediaClosed() {
        guard let c = cur, !c.ended, c.answered else { return }
        finish(c, reason: .remoteEnded)
    }

    func mediaState(_ s: String) {
        guard let c = cur, !c.ended, c.answered else { return }
        if s == "connected" && c.connectedAt == 0 {
            c.connectedAt = Date().timeIntervalSince1970 * 1000
            c.stopTimers()
        }
    }

    // MARK: answer here (the app is in the background, closed, or the page is not showing the call)

    private func answerHere(_ c: Ring) {
        let end = Self.bgTask("hk.answer")
        let fail: (String) -> Void = { [weak self] why in
            CallPip.log("HKCK answer failed: \(why)")
            end()
            guard let self = self, self.cur === c, !c.ended else { return }
            HKCall.shared.close()
            self.finish(c, reason: .failed)
        }
        getCall { [weak self] d in
            guard let self = self, self.cur === c, !c.ended else { end(); return }
            guard let d = d else {
                // no way to read the call here (not signed in yet?): let the page answer if it is there
                c.native = false; c.byPage = true
                self.js(["t": "answer", "cid": c.cid])
                end(); return
            }
            guard d["cid"] as? String == c.cid, d["state"] as? String == "ringing",
                  var offer = d["offer"] as? [String: Any] else {
                CallPip.log("HKCK answer: call already over state=\(d["state"] as? String ?? "?")")
                end(); self.finish(c, reason: .remoteEnded); return
            }
            // the offer is sealed with the chat key once encryption is on (base.html cSeal): open it with the key in the
            // Keychain; without it here, the page answers (same key store)
            var sealKid: String? = nil
            if let sx = offer["sx"] as? String, !sx.isEmpty {
                guard let sdp = HKE2E.open(sx, aad: "c|\(c.cid)|offer") else {
                    CallPip.log("HKCK answer: sealed offer, no key here")
                    c.native = false; c.byPage = true
                    self.js(["t": "answer", "cid": c.cid])
                    end(); return
                }
                offer["sdp"] = sdp; sealKid = HKE2E.kidOf(sx)
            }
            if let f = d["from"] as? String { c.from = f }
            if let v = d["video"] as? Bool { c.video = v }
            // the page shows the self-view only for a camera it knows about: say now whether it will run
            // (camera allowed), the adopt after the answer corrects it if it could not open after all
            c.cam = c.video && AVCaptureDevice.authorizationStatus(for: .video) == .authorized
            self.sendAdopt(c)
            self.iceServers { ice in
                guard self.cur === c, !c.ended else { end(); return }
                HKCall.shared.answerIncoming(offer: offer, video: c.video, ice: ice) { sdp, cam, err in
                    guard self.cur === c, !c.ended else { end(); return }
                    guard let sdp = sdp, let me = self.auth?.me else { fail(err ?? "no answer"); return }
                    c.cam = cam
                    let now = Int64(Date().timeIntervalSince1970 * 1000)
                    // a sealed offer gets a sealed answer, with the same key
                    var ans: [String: FV] = ["type": .s("answer"), "sdp": .s(sdp)]
                    if let k = sealKid {
                        guard let sx = HKE2E.seal(sdp, kid: k, aad: "c|\(c.cid)|answer") else { fail("seal"); return }
                        ans = ["type": .s("answer"), "sdp": .s(""), "sx": .s(sx)]
                    }
                    self.patch(["state": .s("accepted"), "answer": .m(ans), "at": .i(now), "cam": .m([me: .b(cam)])],
                               mask: ["state", "answer", "at", "cam.\(me)"], expectCid: c.cid) { ok in
                        if ok { CallPip.log("HKCK answered here"); self.sendAdopt(c); end() } else { fail("write") }
                    }
                }
            }
        }
        // no connection 40 s after answering: give up (the caller's side gives up too)
        c.timers.append(Timer.scheduledTimer(withTimeInterval: 40, repeats: false) { [weak self] _ in
            guard let self = self, self.cur === c, !c.ended, c.connectedAt == 0 else { return }
            HKCall.shared.close()
            self.finish(c, reason: .failed)
        })
    }

    /// connection helpers for the call: the relay from the worker's /turn (used only when the two phones can't reach each
    /// other directly; its passes last 12 h, renewed after 1 h) or, without it, only the direct way. Never waits over 2.5 s.
    /// Asked for while the phone rings, so answering finds it ready.
    private func iceServers(_ cb: @escaping ([[String: Any]]) -> Void) {
        if let h = iceHot, h.me == auth?.me, h.base == auth?.base, Date().timeIntervalSince(h.t) < 3600 { cb(h.list); return }
        var sent = false
        let end: ([[String: Any]]?) -> Void = { l in
            guard !sent else { return }
            sent = true
            cb(l ?? Self.stun)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { end(nil) }
        withToken { tok, a in
            guard let tok = tok, let a = a else { end(nil); return }
            var r = URLRequest(url: URL(string: Self.pushURL + "/turn")!)
            r.httpMethod = "POST"
            r.timeoutInterval = 4
            r.setValue("Bearer \(tok)", forHTTPHeaderField: "Authorization")
            URLSession.shared.dataTask(with: r) { data, resp, _ in
                let j = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
                let got = j?["iceServers"] as? [[String: Any]] ?? []
                DispatchQueue.main.async {
                    CallPip.log("HKCK ice \(got.isEmpty ? "direct only" : "relay ready") http=\((resp as? HTTPURLResponse)?.statusCode ?? 0)")
                    guard !got.isEmpty else { end(nil); return }
                    let list = got + [Self.stun[1]]
                    self.iceHot = (Date(), a.me, a.base, list)
                    end(list)
                }
            }.resume()
        }
    }

    // MARK: Firestore REST (couples/{cid}/chatmeta/call), signed in with the user's own account

    private enum FV {
        case s(String), b(Bool), i(Int64), m([String: FV])
        var json: [String: Any] {
            switch self {
            case .s(let v): return ["stringValue": v]
            case .b(let v): return ["booleanValue": v]
            case .i(let v): return ["integerValue": String(v)]
            case .m(let v): return ["mapValue": ["fields": v.mapValues { $0.json }]]
            }
        }
    }

    private static func decode(_ v: Any?) -> Any? {
        guard let v = v as? [String: Any] else { return nil }
        if let s = v["stringValue"] as? String { return s }
        if let b = v["booleanValue"] as? Bool { return b }
        if let i = v["integerValue"] as? String { return Double(i) }
        if let d = v["doubleValue"] as? Double { return d }
        if let m = v["mapValue"] as? [String: Any] {
            return (m["fields"] as? [String: Any] ?? [:]).compactMapValues { decode($0) }
        }
        return nil
    }

    private func withToken(_ cb: @escaping (String?, Auth?) -> Void) {
        guard let a = auth else { cb(nil, nil); return }
        if !idTok.isEmpty, idExp > Date().addingTimeInterval(60) { cb(idTok, a); return }
        var r = URLRequest(url: URL(string: "https://securetoken.googleapis.com/v1/token?key=\(a.key)")!)
        r.httpMethod = "POST"
        r.timeoutInterval = 8
        r.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        r.setValue(Bundle.main.bundleIdentifier, forHTTPHeaderField: "X-Ios-Bundle-Identifier")
        var allowed = CharacterSet.alphanumerics; allowed.insert(charactersIn: "-._~")
        let rt = a.rt.addingPercentEncoding(withAllowedCharacters: allowed) ?? a.rt
        r.httpBody = "grant_type=refresh_token&refresh_token=\(rt)".data(using: .utf8)
        URLSession.shared.dataTask(with: r) { data, resp, _ in
            let j = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
            DispatchQueue.main.async {
                guard let t = j?["id_token"] as? String else {
                    CallPip.log("HKCK token failed http=\((resp as? HTTPURLResponse)?.statusCode ?? 0)")
                    cb(nil, a); return
                }
                self.idTok = t
                self.idExp = Date().addingTimeInterval(Double(j?["expires_in"] as? String ?? "") ?? 3600)
                cb(t, a)
            }
        }.resume()
    }

    private func callURL(_ a: Auth, _ query: String = "") -> URL? {
        URL(string: "https://firestore.googleapis.com/v1/projects/\(a.project)/databases/(default)/documents/\(a.base)chatmeta/call" + query)
    }

    /// the call document's fields, or nil if it can't be read
    private func getCall(_ cb: @escaping ([String: Any]?) -> Void) {
        withToken { tok, a in
            guard let tok = tok, let a = a, let url = self.callURL(a) else { cb(nil); return }
            var r = URLRequest(url: url)
            r.timeoutInterval = 8
            r.setValue("Bearer \(tok)", forHTTPHeaderField: "Authorization")
            URLSession.shared.dataTask(with: r) { data, resp, _ in
                let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
                let j = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
                let f = (j?["fields"] as? [String: Any])?.compactMapValues { Self.decode($0) }
                DispatchQueue.main.async {
                    if code != 200 { CallPip.log("HKCK get http=\(code)") }
                    cb(code == 200 ? (f ?? [:]) : nil)
                }
            }.resume()
        }
    }

    /// updates some fields of the call document (only if it is still the call `expectCid`)
    private func patch(_ fields: [String: FV], mask: [String], expectCid: String, _ cb: ((Bool) -> Void)?) {
        withToken { tok, a in
            guard let tok = tok, let a = a else { cb?(false); return }
            let q = "?" + mask.map { "updateMask.fieldPaths=\($0)" }.joined(separator: "&") + "&currentDocument.exists=true"
            guard let url = self.callURL(a, q),
                  let body = try? JSONSerialization.data(withJSONObject: ["fields": fields.mapValues { $0.json }]) else { cb?(false); return }
            // a newer call replaced this one: leave it alone
            self.getCall { d in
                guard let d = d, d["cid"] as? String == expectCid else { cb?(false); return }
                var r = URLRequest(url: url)
                r.httpMethod = "PATCH"
                r.timeoutInterval = 10
                r.setValue("Bearer \(tok)", forHTTPHeaderField: "Authorization")
                r.setValue("application/json", forHTTPHeaderField: "Content-Type")
                r.httpBody = body
                URLSession.shared.dataTask(with: r) { _, resp, _ in
                    let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
                    DispatchQueue.main.async {
                        if code != 200 { CallPip.log("HKCK patch \(mask) http=\(code)") }
                        cb?(code == 200)
                    }
                }.resume()
            }
        }
    }

    // MARK: helpers

    private static func bgTask(_ name: String) -> () -> Void {
        var id = UIBackgroundTaskIdentifier.invalid
        id = UIApplication.shared.beginBackgroundTask(withName: name) {
            if id != .invalid { UIApplication.shared.endBackgroundTask(id); id = .invalid }
        }
        return { if id != .invalid { UIApplication.shared.endBackgroundTask(id); id = .invalid } }
    }

    private static let kcQuery: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                                 kSecAttrService as String: "com.hikayatna.callkit", kSecAttrAccount as String: "auth"]
    private static func kcSet(_ d: Data) {
        SecItemDelete(kcQuery as CFDictionary)
        var q = kcQuery
        q[kSecValueData as String] = d
        // readable while the phone is locked (a call can come in then), never leaves this phone
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }
    private static func kcGet() -> Data? {
        var q = kcQuery
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        return SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess ? out as? Data : nil
    }
}

// MARK: - PushKit

extension HKCallKit: PKPushRegistryDelegate {
    func pushRegistry(_ registry: PKPushRegistry, didUpdate cred: PKPushCredentials, for type: PKPushType) {
        guard type == .voIP else { return }
        let hex = cred.token.map { String(format: "%02x", $0) }.joined()
        if hex != voipToken { CallPip.log("HKCK new voip token") }
        voipToken = hex
        UserDefaults.standard.set(hex, forKey: "hk.voip")
        sendToken()
    }

    func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
        guard type == .voIP else { return }
        voipToken = ""
        UserDefaults.standard.removeObject(forKey: "hk.voip")
    }

    func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload, for type: PKPushType, completion: @escaping () -> Void) {
        let hk = payload.dictionaryPayload["hk"] as? [String: Any] ?? [:]
        let cid = hk["cid"] as? String ?? ""
        CallPip.log("HKCK push cid=\(cid) app=\(UIApplication.shared.applicationState.rawValue)")
        report(cid: cid.isEmpty ? UUID().uuidString : cid, name: hk["name"] as? String ?? "", from: hk["from"] as? String ?? "",
               video: hk["video"] as? Bool ?? false, t: (hk["t"] as? NSNumber)?.doubleValue ?? 0) { _ in completion() }
    }
}

// MARK: - CallKit

extension HKCallKit: CXProviderDelegate {
    func providerDidReset(_ provider: CXProvider) {
        CallPip.log("HKCK provider reset")
        if let c = cur { c.ended = true; c.stopTimers() }
        cur = nil
        HKCall.shared.close()
    }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        guard let c = cur, c.uuid == action.callUUID, !c.ended else { action.fail(); return }
        c.answered = true
        c.stopTimers()
        HKCall.prepareCallKitAudio()
        let active = UIApplication.shared.applicationState == .active
        CallPip.log("HKCK answer byPage=\(c.byPage) active=\(active) pageHas=\(pageCid == c.cid)")
        if !c.byPage && active && pageCid == c.cid {
            // the app is in front and the page shows this call: its own Accept does it
            c.byPage = true
            js(["t": "answer", "cid": c.cid])
        }
        action.fulfill()
        if !c.byPage {
            c.native = true
            answerHere(c)
        } else {
            c.timers.append(Timer.scheduledTimer(withTimeInterval: 40, repeats: false) { [weak self] _ in
                guard let self = self, self.cur === c, !c.ended, c.connectedAt == 0, !HKCall.shared.active else { return }
                self.finish(c, reason: .failed)
            })
        }
    }

    /// Decline (ringing) or the red button (in a call) on the system screen
    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        guard let c = cur, c.uuid == action.callUUID else { action.fulfill(); return }
        let wasAnswered = c.answered
        finish(c, reason: nil)
        CallPip.log("HKCK user ended answered=\(wasAnswered)")
        let end = Self.bgTask("hk.end")
        if wasAnswered {
            let dur = c.connectedAt > 0 ? Int64((Date().timeIntervalSince1970 * 1000 - c.connectedAt) / 1000) : 0
            patch(["state": .s("ended"), "dur": .i(dur)], mask: ["state", "dur"], expectCid: c.cid) { _ in end() }
        } else {
            patch(["state": .s("declined")], mask: ["state"], expectCid: c.cid) { _ in end() }
        }
        js(["t": "end", "cid": c.cid])
        HKCall.shared.close()
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXSetMutedCallAction) {
        HKCall.shared.setMuted(action.isMuted)
        js(["t": "mute", "on": action.isMuted])
        action.fulfill()
    }

    func provider(_ provider: CXProvider, perform action: CXSetHeldCallAction) { action.fail() }

    func provider(_ provider: CXProvider, didActivate audioSession: AVAudioSession) {
        audioOn = true
        CallPip.log("HKCK audio on")
        #if !targetEnvironment(simulator)
        let r = RTCAudioSession.sharedInstance()
        r.audioSessionDidActivate(audioSession)
        r.isAudioEnabled = true
        // video calls on the loudspeaker, like FaceTime (the page's speaker button can still change it)
        if cur?.video == true {
            r.lockForConfiguration()
            try? r.overrideOutputAudioPort(.speaker)
            r.unlockForConfiguration()
        }
        #endif
    }

    func provider(_ provider: CXProvider, didDeactivate audioSession: AVAudioSession) {
        audioOn = false
        CallPip.log("HKCK audio off")
        #if !targetEnvironment(simulator)
        let r = RTCAudioSession.sharedInstance()
        r.audioSessionDidDeactivate(audioSession)
        r.isAudioEnabled = false
        #endif
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { HKAudioMode.apply() }
    }
}
