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
///   {op:"stop", cancel:bool}   -> {ok:true, b64, mime:"audio/mp4", dur} | {ok:true, cancelled:true} | {ok:false, err}
/// While it records, the level (0...1) goes to the page ~20 times a second: window.__hkRecLv(v)
final class HKRec: NSObject, WKScriptMessageHandlerWithReply {
    static let shared = HKRec()
    weak var webView: WKWebView?
    private(set) var active = false
    private var rec: AVAudioRecorder?
    private var timer: Timer?
    private let url = FileManager.default.temporaryDirectory.appendingPathComponent("hkrec.m4a")

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let body = message.body as? [String: Any] ?? [:]
        switch body["op"] as? String ?? "" {
        case "start": start { replyHandler($0, nil) }
        case "stop": replyHandler(stop(cancel: body["cancel"] as? Bool ?? false), nil)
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

    private func start(_ reply: @escaping ([String: Any]) -> Void) {
        if active { reply(["ok": true]); return }
        if HKCall.shared.active || HKCallKit.shared.managesAudio { reply(["ok": false, "err": "call"]); return }
        permission { [weak self] ok in
            guard let self = self else { return }
            guard ok else { reply(["ok": false, "err": "denied"]); return }
            let s = AVAudioSession.sharedInstance()
            do {
                // no .allowBluetooth (= HFP): AirPods stay in A2DP, so nothing has to switch before recording
                try s.setCategory(.playAndRecord, mode: .default, options: [.allowBluetoothA2DP, .defaultToSpeaker])
                try? s.setPreferredInput(nil)
                try s.setActive(true)
                try? FileManager.default.removeItem(at: self.url)
                let r = try AVAudioRecorder(url: self.url, settings: [
                    AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 1,
                    AVEncoderBitRateKey: 48000, AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue])
                r.isMeteringEnabled = true
                guard r.record() else { throw NSError(domain: "hkrec", code: 1, userInfo: [NSLocalizedDescriptionKey: "record() failed"]) }
                self.rec = r
                self.active = true
                self.timer = Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { [weak self] _ in self?.level() }
                NSLog("HKREC start input=%@", s.currentRoute.inputs.first?.portType.rawValue ?? "-")
                reply(["ok": true])
            } catch {
                NSLog("HKREC start error %@", String(describing: error))
                self.finish()
                reply(["ok": false, "err": String(describing: error)])
            }
        }
    }

    private func level() {
        guard let r = rec, r.isRecording else { return }
        r.updateMeters()
        let amp = pow(10, Double(r.averagePower(forChannel: 0)) / 20)
        webView?.evaluateJavaScript("window.__hkRecLv&&window.__hkRecLv(\(String(format: "%.4f", amp)))", completionHandler: nil)
    }

    private func stop(cancel: Bool) -> [String: Any] {
        guard let r = rec else { return ["ok": false, "err": "not recording"] }
        let dur = r.currentTime
        r.stop()
        finish()
        defer { try? FileManager.default.removeItem(at: url) }
        if cancel { return ["ok": true, "cancelled": true] }
        guard let d = try? Data(contentsOf: url), !d.isEmpty else { return ["ok": false, "err": "empty"] }
        NSLog("HKREC stop %.1fs %d bytes", dur, d.count)
        return ["ok": true, "b64": d.base64EncodedString(), "mime": "audio/mp4", "dur": dur]
    }

    /// back to how the app was before: the user's music comes back, the page's own sounds mix again
    private func finish() {
        timer?.invalidate(); timer = nil
        rec = nil
        guard active else { return }
        active = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        HKAudioMode.apply()
    }

}
