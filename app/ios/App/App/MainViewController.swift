import UIKit
import WebKit
import Capacitor
import AVFoundation
import AVKit
import WebRTC
import QuickLook

/// Root view controller (created by SceneDelegate).
/// The page itself scrolls inside a web container (#hkscr), which gets the
/// native iOS rubber-band bounce on its own, so the outer WebView must NOT
/// bounce: that keeps the bottom navigation bar perfectly fixed.
///
/// Keyboard: iOS tells us the keyboard's final height and animation duration
/// the moment it STARTS moving; we pass them to the page (window.__hkKb) so the
/// chat slides together with the keyboard instead of jumping after it.
/// While the chat is open the page asks us (message "hkkb" {pin:true}) to keep
/// the WebView from scrolling the whole page up to reveal the text field.
class MainViewController: CAPBridgeViewController, WKScriptMessageHandler {
    private var pinDoc = false
    private lazy var hapLight = UIImpactFeedbackGenerator(style: .light)
    private lazy var hapMed = UIImpactFeedbackGenerator(style: .medium)
    private lazy var hapHard = UIImpactFeedbackGenerator(style: .heavy)
    private lazy var hapDone = UINotificationFeedbackGenerator()
    private var kbHeight: CGFloat = -1
    private var kbObserver: NSObjectProtocol?
    private var bgFlushObserver: NSObjectProtocol?
    private var offsetObserver: NSKeyValueObservation?
    // calls: earpiece / speaker (message "hkaudio" {on, spk})
    private var callOn = false
    private var callSpk = false
    private var routeObserver: NSObjectProtocol?
    // ring-back tone while calling (message "hkaudio" {ring:true/false}); played here because iOS blocks it in the page
    private var ringPlayer: AVAudioPlayer?
    private var interruptObserver: NSObjectProtocol?
    private var ringWanted = false
    // video calls: the partner's video in a system floating window when the user leaves the app (message "hkpip")
    private let pip = CallPip()

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let wv = webView else { return }
        let navy = UIColor(red: 0x1a/255.0, green: 0x20/255.0, blue: 0x52/255.0, alpha: 1)
        view.backgroundColor = navy
        wv.isOpaque = false
        wv.backgroundColor = navy
        wv.scrollView.backgroundColor = navy
        wv.scrollView.bounces = false
        wv.scrollView.alwaysBounceVertical = false
        wv.configuration.userContentController.add(WeakScriptHandler(self), name: "hkkb")
        wv.configuration.userContentController.add(WeakScriptHandler(self), name: "hkaudio")
        wv.configuration.userContentController.add(WeakScriptHandler(self), name: "hkpip")
        // calls run natively (HKCall): the page sends {op: open / offer / answer / remote / views / close ...}
        wv.configuration.userContentController.add(WeakScriptHandler(self), name: "hkrtc")
        // incoming calls on the system call screen (HKCallKit): VoIP address, sign-in for answering, call state
        wv.configuration.userContentController.add(WeakScriptHandler(self), name: "hkck")
        // a light tap felt in the hand (swipe-to-reply reaching its point); the web vibration API does nothing on iPhone
        wv.configuration.userContentController.add(WeakScriptHandler(self), name: "hkhap")
        // documents in the chat open in Quick Look (with its share / save button), like WhatsApp
        wv.configuration.userContentController.add(WeakScriptHandler(self), name: "hkdoc")
        // subscription prices / purchases straight from StoreKit when RevenueCat can't give them (HKStore.swift)
        wv.configuration.userContentController.addScriptMessageHandler(HKStore.shared, contentWorld: .page, name: "hkstore")
        // voice notes recorded natively, so AirPods don't make the recording start ~3 s late (HKRec.swift)
        wv.configuration.userContentController.addScriptMessageHandler(HKRec.shared, contentWorld: .page, name: "hkrec")
        HKRec.shared.webView = wv
        // voice notes played during a call, inside the call's own audio (HKPlay in HKRec.swift)
        wv.configuration.userContentController.addScriptMessageHandler(HKPlay.shared, contentWorld: .page, name: "hkplay")
        HKPlay.shared.webView = wv
        // videos for the chat: picked without iOS converting them first, made smaller by the video chip (HKVid.swift)
        wv.configuration.userContentController.addScriptMessageHandler(HKVid.shared, contentWorld: .page, name: "hkvid")
        HKVid.shared.webView = wv
        HKVid.shared.host = self
        // quiet reminders of the couple's morning (HKMorn.swift)
        wv.configuration.userContentController.addScriptMessageHandler(HKMorn.shared, contentWorld: .page, name: "hkmorn")
        HKMorn.shared.webView = wv
        bridge?.notificationRouter.localNotificationHandler = HKMorn.shared
        // location in the chat: send where I am / share it live, Apple Maps pictures (HKLoc.swift)
        wv.configuration.userContentController.addScriptMessageHandler(HKLoc.shared, contentWorld: .page, name: "hkloc")
        // photos/videos shared to حكايتنا from other apps' share sheet (HKShareIn.swift, HKShare extension)
        wv.configuration.userContentController.addScriptMessageHandler(HKShareIn.shared, contentWorld: .page, name: "hkshare")
        HKShareIn.shared.webView = wv
        // end-to-end encrypted chat: its keys in the Keychain, shared with the notification extension (HKE2E.swift)
        wv.configuration.userContentController.addScriptMessageHandler(HKE2E.shared, contentWorld: .page, name: "hke2e")
        #if targetEnvironment(simulator)
        // a simulator must never save its notification / call addresses: it would replace the account's real iPhone,
        // whose calls and notifications would then go to the simulator (native.js save() checks this flag)
        wv.configuration.userContentController.addUserScript(
            WKUserScript(source: "window.__hkSim=true;", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        HKCall.shared.webView = wv
        routeObserver = NotificationCenter.default.addObserver(
            forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main
        ) { [weak self] note in
if self?.callOn == true {
                let why = (note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt) ?? 0
                Self.logRoute("change reason=\(why)")
            }
            // WebKit may reset the audio session when the microphone starts: put our choice back
            guard let self = self, self.callOn else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { self.applyCallRoute(onlyIfWrong: true); self.keepRingback() }
        }
        interruptObserver = NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
        ) { [weak self] note in
            guard self?.callOn == true else { return }
            let t = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) ?? 9
            Self.logRoute("interruption type=\(t)")
            if t == 0 {
                self?.keepRingback()
                // the call's audio was interrupted (another sound took over): take it back, so the partner hears us again
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { self?.applyCallRoute(onlyIfWrong: false) }
            }
        }
        // leaving the app: give the page a few seconds to save "left the app" (so the partner's messages come as
        // notifications right away) before iOS freezes it
        bgFlushObserver = NotificationCenter.default.addObserver(
            forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
        ) { _ in
            var task = UIBackgroundTaskIdentifier.invalid
            task = UIApplication.shared.beginBackgroundTask(withName: "hk.flush") {
                UIApplication.shared.endBackgroundTask(task); task = .invalid
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 6) {
                if task != .invalid { UIApplication.shared.endBackgroundTask(task); task = .invalid }
            }
        }
        hideKeyboardAccessoryBar(wv)
        kbObserver = NotificationCenter.default.addObserver(
            forName: UIResponder.keyboardWillChangeFrameNotification, object: nil, queue: .main
        ) { [weak self] note in
            self?.keyboardWillChange(note)
        }
        offsetObserver = wv.scrollView.observe(\.contentOffset, options: [.new]) { [weak self] sv, _ in
            guard let self = self, self.pinDoc, sv.contentOffset != .zero else { return }
            sv.contentOffset = .zero
        }
    }

    deinit {
        if let o = kbObserver { NotificationCenter.default.removeObserver(o) }
        if let o = routeObserver { NotificationCenter.default.removeObserver(o) }
        if let o = interruptObserver { NotificationCenter.default.removeObserver(o) }
        offsetObserver?.invalidate()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "hkrtc", let body = message.body as? [String: Any] { HKCall.shared.handle(body); return }
        if message.name == "hkck", let body = message.body as? [String: Any] { HKCallKit.shared.handle(body); return }
        if message.name == "hkhap" {
            // One generator per strength, kept and warmed up ahead ("p" when a finger lands on the chat): a new generator
            // on every tap held the main thread, and the web view's screen with it (~0.5 s freeze in the simulator).
            // "m": a fuller tap (double-tap heart); anything else: the light tick (swipe-to-reply)
            let s = message.body as? String
            if s == "p" { hapLight.prepare(); hapMed.prepare(); return }
            // "h": a hard hit (capture, tomato), "s": the success pattern (a win): both only in the games
            if s == "s" { hapDone.notificationOccurred(.success); hapDone.prepare(); return }
            let g = s == "h" ? hapHard : s == "m" ? hapMed : hapLight
            g.impactOccurred(); g.prepare(); return
        }
        if message.name == "hkdoc", let body = message.body as? [String: Any],
           let path = body["path"] as? String {
            HKDoc.shared.open(path: path, name: body["name"] as? String ?? "", from: self); return
        }
        if message.name == "hkpip", let body = message.body as? [String: Any] {
            if let f = body["f"] as? String { pip.frame(f); return }
            if let on = body["on"] as? Bool { if on { pip.start(in: view) } else { pip.stop() } }
            return
        }
        if message.name == "hkaudio", let body = message.body as? [String: Any] {
            if let line = body["log"] as? String { CallPip.log("HKLOG \(line)"); return }
            if let t = body["as"] as? String {
                HKAudioMode.set(t, api: body["api"] as? Bool ?? false)
                // something in the page started / stopped playing during a call: make sure the call still has its audio
                if callOn { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in self?.applyCallRoute(onlyIfWrong: true) } }
                return
            }
            if let ring = body["ring"] as? Bool {
                ringWanted = ring
                if ring {
                    if let p = ringPlayer { if !p.isPlaying { p.play() } } else { startRingback() }
                } else { stopRingback() }
                return
            }
            let on = body["on"] as? Bool ?? false
            callOn = on
            callSpk = on && (body["spk"] as? Bool ?? false)
            // voice call on the earpiece: screen turns off when the phone is held to the ear (proximity sensor)
            let video = body["video"] as? Bool ?? false
            UIDevice.current.isProximityMonitoringEnabled = on && !callSpk && !video
            if on {
                applyCallRoute(onlyIfWrong: false)
                // the player may look "playing" but be silenced by the session change: restart it
                if ringWanted { keepRingback() }
                // the microphone may start a moment later and change the session: apply again
                for t in [0.4, 1.2, 2.5] {
                    DispatchQueue.main.asyncAfter(deadline: .now() + t) { [weak self] in self?.applyCallRoute(onlyIfWrong: true); self?.keepRingback() }
                }
            } else {
                ringWanted = false
                stopRingback()
                try? AVAudioSession.sharedInstance().overrideOutputAudioPort(.none)
                // the call is over: back to sounds that mix with the user's music
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { HKAudioMode.apply() }
            }
            return
        }
        guard message.name == "hkkb", let body = message.body as? [String: Any] else { return }
        if let pin = body["pin"] as? Bool {
            pinDoc = pin
            if pin, let sv = webView?.scrollView, sv.contentOffset != .zero { sv.contentOffset = .zero }
        }
    }

    private func keyboardWillChange(_ note: Notification) {
        guard let wv = webView, let info = note.userInfo,
              let end = (info[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue else { return }
        let duration = (info[UIResponder.keyboardAnimationDurationUserInfoKey] as? NSNumber)?.doubleValue ?? 0.25
        let space = wv.window?.screen.coordinateSpace ?? UIScreen.main.coordinateSpace
        let frame = wv.convert(end, from: space)
        var h = wv.bounds.intersection(frame).height
        // floating / undocked keyboard (iPad) does not cover the bottom of the page
        if frame.maxY < wv.bounds.maxY - 1 || frame.width < wv.bounds.width * 0.9 { h = 0 }
        h = max(0, min(h, wv.bounds.height))
        if abs(h - kbHeight) < 0.5 { return }
        kbHeight = h
        let js = String(format: "window.__hkKb&&window.__hkKb(%.1f,%.3f)", h, duration)
        wv.evaluateJavaScript(js, completionHandler: nil)
    }

    /// Calls: voice calls start in the earpiece (like a phone call); the speaker button switches to the loudspeaker.
    /// Headphones / Bluetooth keep working (the system routes to them when connected).
    private func applyCallRoute(onlyIfWrong: Bool) {
        guard callOn else { return }
        let s = AVAudioSession.sharedInstance()
        let outs = s.currentRoute.outputs.map { $0.portType }
        let external = outs.contains { [.headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE, .airPlay, .carAudio, .usbAudio].contains($0) }
        let onSpeaker = outs.contains(.builtInSpeaker)
        if onlyIfWrong {
            if external { return }
            if callSpk == onSpeaker && s.category == .playAndRecord { return }
        }
        // native call (HKCall): its own non-mixable session is already set up; only pick speaker / earpiece.
        // A call on the system call screen (CallKit) too, even before its media starts: never the web-call branch below
        if HKCall.shared.active || HKCallKit.shared.managesAudio {
            let r = RTCAudioSession.sharedInstance()
            r.lockForConfiguration()
            do {
                if s.category != .playAndRecord || s.categoryOptions.contains(.mixWithOthers) {
                    try r.setCategory(.playAndRecord, mode: .voiceChat, options: [.allowBluetooth, .allowBluetoothA2DP])
                }
                if !external { try r.overrideOutputAudioPort(callSpk ? .speaker : .none) }
                // CallKit activates the session of a call on the system call screen itself
                if !onlyIfWrong && !HKCallKit.shared.managesAudio { try r.setActive(true) }
            } catch { print("hkaudio native route error: \(error)") }
            r.unlockForConfiguration()
            Self.logRoute("applied native want=\(callSpk ? "speaker" : "earpiece")")
            return
        }
        do {
            // mixWithOthers: WebKit runs the call's mic/camera in its own process with its own audio session; without it our
            // session (ring-back player) and WebKit's kept interrupting each other every few seconds: the camera preview
            // froze and the ring-back started over again and again.
            var opts: AVAudioSession.CategoryOptions = [.allowBluetooth, .allowBluetoothA2DP, .mixWithOthers]
            // no .defaultToSpeaker: the speaker is chosen with overrideOutputAudioPort below, so switching
            // speaker <-> earpiece never has to change the category (which would restart WebKit's capture)
            // Once WebKit has the mic/camera open it owns the session (playAndRecord): changing its mode or options
            // here restarts WebKit's capture, which froze the camera preview and stalled the page during video calls.
            // So only set the category when nobody has set it yet; the speaker/earpiece choice is the output override below.
            if s.category != .playAndRecord || !s.categoryOptions.contains(.mixWithOthers) {
                try s.setCategory(.playAndRecord, mode: .voiceChat, options: opts)
            }
            if !external { try s.overrideOutputAudioPort(callSpk ? .speaker : .none) }
            if !onlyIfWrong { try s.setActive(true) }
            Self.logRoute("applied want=\(callSpk ? "speaker" : "earpiece")")
        } catch {
            print("hkaudio route error: \(error)")
        }
    }

    /// One line per audio route event, for checking calls from the Mac console (device logs).
    static func logRoute(_ what: String) {
        let s = AVAudioSession.sharedInstance()
        let outs = s.currentRoute.outputs.map { $0.portType.rawValue }.joined(separator: ",")
        print("HKROUTE \(what) outputs=\(outs) cat=\(s.category.rawValue) mode=\(s.mode.rawValue) opts=\(s.categoryOptions.rawValue)")
    }

    /// Ring-back: 440+480 Hz for 1.2 s, then 2.8 s of silence, looped (like a phone line), through the call's route.
    private func startRingback() {
        stopRingback()
        if callOn { applyCallRoute(onlyIfWrong: true) }
        guard let p = try? AVAudioPlayer(data: Self.ringbackWav) else { return }
        p.numberOfLoops = -1
        p.volume = 1
        p.prepareToPlay()
        if p.play() { ringPlayer = p } else { print("hkaudio ringback did not start") }
    }

    /// Switching earpiece / speaker changes the audio session, which stops the player: start it again if still ringing.
    private func keepRingback() {
        guard ringWanted, callOn else { return }
        if let p = ringPlayer {
            if !p.isPlaying { p.play() }
            return
        }
        startRingback()
    }

    private func stopRingback() {
        ringPlayer?.stop()
        ringPlayer = nil
    }

    private static let ringbackWav: Data = {
        let sr = 16000, n = sr * 4
        var pcm = [Int16](repeating: 0, count: n)
        for i in 0..<Int(Double(sr) * 1.2) {
            let t = Double(i) / Double(sr)
            let fade = min(1, t * 40, (1.2 - t) * 40)
            let v = (sin(2 * .pi * 440 * t) + sin(2 * .pi * 480 * t)) * 0.5 * 0.6 * fade
            pcm[i] = Int16(max(-1, min(1, v)) * 32767)
        }
        var d = Data()
        func u32(_ x: UInt32) { var v = x.littleEndian; d.append(Data(bytes: &v, count: 4)) }
        func u16(_ x: UInt16) { var v = x.littleEndian; d.append(Data(bytes: &v, count: 2)) }
        d.append("RIFF".data(using: .ascii)!); u32(UInt32(36 + n * 2)); d.append("WAVE".data(using: .ascii)!)
        d.append("fmt ".data(using: .ascii)!); u32(16); u16(1); u16(1); u32(UInt32(sr)); u32(UInt32(sr * 2)); u16(2); u16(16)
        d.append("data".data(using: .ascii)!); u32(UInt32(n * 2))
        pcm.withUnsafeBufferPointer { d.append(Data(buffer: $0)) }
        return d
    }()

    /// Removes the grey "‹ › Done" bar iOS shows above the keyboard for web text fields,
    /// so the chat input sits right on top of the keyboard like a native messenger.
    private func hideKeyboardAccessoryBar(_ wv: WKWebView) {
        guard let content = wv.scrollView.subviews.first(where: {
            String(describing: type(of: $0)).hasPrefix("WKContent")
        }) else { return }
        let base: AnyClass = type(of: content)
        let name = NSStringFromClass(base) + "_HKNoAccessory"
        var cls: AnyClass? = NSClassFromString(name)
        if cls == nil, let made = objc_allocateClassPair(base, name, 0) {
            let block: @convention(block) (AnyObject) -> UIView? = { _ in nil }
            class_addMethod(made, #selector(getter: UIResponder.inputAccessoryView),
                            imp_implementationWithBlock(block), "@@:")
            objc_registerClassPair(made)
            cls = made
        }
        if let cls = cls { object_setClass(content, cls) }
    }
}

/// The app's audio session outside calls. Our own little sounds (chat, kisses, games) must MIX with the user's music
/// (YouTube, Spotify, Apple Music...) and never stop it: .ambient. A voice message / video the user plays gets .playback
/// (the music pauses, like WhatsApp) and .ambient comes back when it stops. The page says which one it needs
/// (message "hkaudio" {as: "ambient" | "playback" | "auto"}); "auto" = the microphone is in use (voice note, web call):
/// WebKit sets the session up itself then. Calls (HKCall / CallKit) own the session while they run.
/// Without this the app kept iOS's default (solo ambient), which stops other apps' audio as soon as a sound starts.
enum HKAudioMode {
    private(set) static var want = "ambient"
    static func set(_ t: String, api: Bool = false) {
        want = t
        apply()
        let s = AVAudioSession.sharedInstance()
        CallPip.log("HKAS \(t) api=\(api) cat=\(s.category.rawValue) otherAudio=\(s.isOtherAudioPlaying)")
    }
    static func apply() {
        if HKCall.shared.active || HKCallKit.shared.managesAudio || HKRec.shared.active { return }
        let s = AVAudioSession.sharedInstance()
        do {
            switch want {
            case "playback":
                if s.category != .playback || s.mode != .default || !s.categoryOptions.isEmpty { try s.setCategory(.playback, mode: .default, options: []) }
            case "ambient":
                if s.category != .ambient || s.mode != .default { try s.setCategory(.ambient, mode: .default, options: []) }
            default: break
            }
        } catch { CallPip.log("HKAS error \(error)") }
    }
}

/// WKUserContentController keeps a strong reference to its handlers; this avoids a retain cycle.
private class WeakScriptHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        target?.userContentController(c, didReceive: m)
    }
}

/// Picture in picture for video calls. The page sends the partner's video as JPEG frames; they are shown in an
/// AVSampleBufferDisplayLayer inside the system video-call PiP window, which starts by itself when the user
/// swipes out of the app (canStartPictureInPictureAutomaticallyFromInline) and closes when they come back.
final class CallPip: NSObject, AVPictureInPictureControllerDelegate {
    /// Debug notes, also kept in Documents/hkpip.log (last ~200 KB) so they can be pulled from the phone after a test.
    static func log(_ line: String) {
        print(line)
        let f = DateFormatter(); f.dateFormat = "HH:mm:ss.SSS"
        guard let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first,
              let d = (f.string(from: Date()) + " " + line + "\n").data(using: .utf8) else { return }
        let url = dir.appendingPathComponent("hkpip.log")
        if let h = try? FileHandle(forWritingTo: url) {
            if (try? h.seekToEnd()) ?? 0 > 200_000 { try? h.truncate(atOffset: 0) }
            h.write(d); try? h.close()
        } else { try? d.write(to: url) }
    }
    private final class LayerView: UIView {
        override class var layerClass: AnyClass { AVSampleBufferDisplayLayer.self }
        var sbl: AVSampleBufferDisplayLayer { layer as! AVSampleBufferDisplayLayer }
    }
    private var ctl: AVPictureInPictureController?
    private var source: UIView?
    private var content: LayerView?
    private var lastSize = CGSize.zero
    private let queue = DispatchQueue(label: "hk.pip.decode")
    private var possibleObs: NSKeyValueObservation?
    private var bgObs: NSObjectProtocol?
    private var resignObs: NSObjectProtocol?
    private var activeObs: NSObjectProtocol?
    private var frames = 0

    func start(in host: UIView) {
        guard ctl == nil, AVPictureInPictureController.isPictureInPictureSupported() else {
            CallPip.log("HKPIP not started: supported=\(AVPictureInPictureController.isPictureInPictureSupported()) running=\(ctl != nil)"); return
        }
        // the window grows out of / shrinks back into this view: the whole screen, behind the page
        let src = UIView(frame: host.bounds)
        src.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        src.isUserInteractionEnabled = false
        host.insertSubview(src, at: 0)
        let vc = AVPictureInPictureVideoCallViewController()
        vc.preferredContentSize = CGSize(width: 9, height: 16)
        let lv = LayerView(frame: vc.view.bounds)
        lv.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        lv.sbl.videoGravity = .resizeAspectFill
        lv.backgroundColor = .black
        vc.view.addSubview(lv)
        let c = AVPictureInPictureController(contentSource: .init(activeVideoCallSourceView: src, contentViewController: vc))
        c.canStartPictureInPictureAutomaticallyFromInline = true
        c.delegate = self
        ctl = c; source = src; content = lv; lastSize = .zero
        possibleObs = c.observe(\.isPictureInPicturePossible, options: [.new]) { c, _ in CallPip.log("HKPIP possible=\(c.isPictureInPicturePossible)") }
        // iOS did not start it by itself during a call (WebKit plays the call audio in its own process), so start it
        // ourselves the moment the user starts leaving the app, and close it when they come back
        resignObs = NotificationCenter.default.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
            guard let c = self?.ctl, !c.isPictureInPictureActive else { return }
            CallPip.log("HKPIP resign: start possible=\(c.isPictureInPicturePossible)")
            c.startPictureInPicture()
        }
        activeObs = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            guard let c = self?.ctl, c.isPictureInPictureActive else { return }
            CallPip.log("HKPIP active again: stop")
            c.stopPictureInPicture()
        }
        bgObs = NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            let a = AVAudioSession.sharedInstance()
            CallPip.log("HKPIP background: possible=\(self?.ctl?.isPictureInPicturePossible ?? false) active=\(self?.ctl?.isPictureInPictureActive ?? false) layer=\(self?.content?.sbl.status.rawValue ?? -1) cat=\(a.category.rawValue) otherAudio=\(a.isOtherAudioPlaying) frames=\(self?.frames ?? 0)")
        }
        CallPip.log("HKPIP start possible=\(c.isPictureInPicturePossible)")
    }

    func stop() {
        CallPip.log("HKPIP stop frames=\(frames)")
        possibleObs = nil
        if let o = bgObs { NotificationCenter.default.removeObserver(o); bgObs = nil }
        if let o = resignObs { NotificationCenter.default.removeObserver(o); resignObs = nil }
        if let o = activeObs { NotificationCenter.default.removeObserver(o); activeObs = nil }
        ctl?.stopPictureInPicture()
        ctl?.delegate = nil
        ctl = nil
        content?.sbl.flushAndRemoveImage()
        content = nil
        source?.removeFromSuperview()
        source = nil
    }

    func frame(_ dataURL: String) {
        guard ctl != nil, let comma = dataURL.firstIndex(of: ",") else { return }
        let b64 = String(dataURL[dataURL.index(after: comma)...])
        queue.async { [weak self] in
            guard let data = Data(base64Encoded: b64), let img = UIImage(data: data)?.cgImage,
                  let sb = Self.sampleBuffer(img) else { return }
            DispatchQueue.main.async {
                guard let self = self, let lv = self.content, let c = self.ctl else { return }
                let size = CGSize(width: img.width, height: img.height)
                if size != self.lastSize, let vc = c.contentSource?.activeVideoCallContentViewController {
                    self.lastSize = size; vc.preferredContentSize = size
                }
                if lv.sbl.status == .failed { lv.sbl.flush() }
                lv.sbl.enqueue(sb)
                self.frames += 1
                if self.frames % 60 == 1 { CallPip.log("HKPIP frame \(self.frames) \(Int(size.width))x\(Int(size.height)) layer=\(lv.sbl.status.rawValue) err=\(String(describing: lv.sbl.error))") }
            }
        }
    }

    private static func sampleBuffer(_ img: CGImage) -> CMSampleBuffer? {
        let w = img.width, h = img.height
        var pb: CVPixelBuffer?
        let attrs = [kCVPixelBufferCGImageCompatibilityKey: true, kCVPixelBufferCGBitmapContextCompatibilityKey: true,
                     kCVPixelBufferIOSurfacePropertiesKey: [:] as [String: Any]] as CFDictionary
        guard CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_32BGRA, attrs, &pb) == kCVReturnSuccess, let buf = pb else { return nil }
        CVPixelBufferLockBaseAddress(buf, [])
        let ctx = CGContext(data: CVPixelBufferGetBaseAddress(buf), width: w, height: h, bitsPerComponent: 8,
                            bytesPerRow: CVPixelBufferGetBytesPerRow(buf), space: CGColorSpaceCreateDeviceRGB(),
                            bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
        ctx?.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
        CVPixelBufferUnlockBaseAddress(buf, [])
        var fmt: CMVideoFormatDescription?
        guard CMVideoFormatDescriptionCreateForImageBuffer(allocator: nil, imageBuffer: buf, formatDescriptionOut: &fmt) == noErr, let f = fmt else { return nil }
        var timing = CMSampleTimingInfo(duration: .invalid, presentationTimeStamp: CMClockGetTime(CMClockGetHostTimeClock()), decodeTimeStamp: .invalid)
        var sb: CMSampleBuffer?
        guard CMSampleBufferCreateReadyWithImageBuffer(allocator: nil, imageBuffer: buf, formatDescription: f, sampleTiming: &timing, sampleBufferOut: &sb) == noErr, let out = sb else { return nil }
        if let arr = CMSampleBufferGetSampleAttachmentsArray(out, createIfNecessary: true), CFArrayGetCount(arr) > 0 {
            let dict = unsafeBitCast(CFArrayGetValueAtIndex(arr, 0), to: CFMutableDictionary.self)
            CFDictionarySetValue(dict, Unmanaged.passUnretained(kCMSampleAttachmentKey_DisplayImmediately).toOpaque(),
                                 Unmanaged.passUnretained(kCFBooleanTrue).toOpaque())
        }
        return out
    }

    func pictureInPictureController(_ c: AVPictureInPictureController, failedToStartPictureInPictureWithError error: Error) {
        CallPip.log("HKPIP failed \(error)")
    }
    func pictureInPictureControllerDidStartPictureInPicture(_ c: AVPictureInPictureController) { CallPip.log("HKPIP started") }
    func pictureInPictureController(_ c: AVPictureInPictureController, restoreUserInterfaceForPictureInPictureStopWithCompletionHandler completionHandler: @escaping (Bool) -> Void) {
        completionHandler(true)
    }
}

/// A document from the chat, shown with Quick Look. The page hands over the file it keeps on this phone
/// (Library/hkmedia/<id>.<ext>, see media.js); a copy under its real name goes to tmp/hkdoc so that "Save to Files"
/// and sharing keep the name the sender gave it.
final class HKDoc: NSObject, QLPreviewControllerDataSource {
    static let shared = HKDoc()
    private var item: URL?

    func open(path: String, name: String, from vc: UIViewController) {
        let fm = FileManager.default
        guard let src = URL(string: path), src.isFileURL,
              let lib = fm.urls(for: .libraryDirectory, in: .userDomainMask).first else { return }
        // only files the app itself keeps for the chat
        let root = lib.appendingPathComponent("hkmedia", isDirectory: true).resolvingSymlinksInPath().path + "/"
        let file = src.resolvingSymlinksInPath()
        guard file.path.hasPrefix(root), !file.path.contains("/../"), fm.fileExists(atPath: file.path) else { return }
        var nm = name.components(separatedBy: CharacterSet(charactersIn: "/\\:\u{0}")).joined(separator: "-")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if nm.isEmpty || nm.hasPrefix(".") { nm = "file" + nm }
        if (nm as NSString).pathExtension.isEmpty, !file.pathExtension.isEmpty, file.pathExtension != "bin" {
            nm += "." + file.pathExtension
        }
        if nm.count > 120 {
            let e = (nm as NSString).pathExtension
            nm = String(nm.prefix(110)) + (e.isEmpty ? "" : "." + e)
        }
        let dir = fm.temporaryDirectory.appendingPathComponent("hkdoc", isDirectory: true)
        try? fm.removeItem(at: dir)
        let sub = dir.appendingPathComponent(UUID().uuidString, isDirectory: true)
        let dst = sub.appendingPathComponent(nm)
        do {
            try fm.createDirectory(at: sub, withIntermediateDirectories: true)
            try fm.copyItem(at: file, to: dst)
        } catch { return }
        item = dst
        let ql = QLPreviewController()
        ql.dataSource = self
        var top: UIViewController = vc
        while let p = top.presentedViewController { top = p }
        top.present(ql, animated: true)
    }

    func numberOfPreviewItems(in controller: QLPreviewController) -> Int { item == nil ? 0 : 1 }
    func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
        (item ?? URL(fileURLWithPath: "/")) as NSURL
    }
}
