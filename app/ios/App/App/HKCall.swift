import UIKit
import WebKit
import AVFoundation
import AVKit
import CoreImage
import WebRTC

/// Native calls for the iPhone app (2026-12-11).
///
/// Why: a WebRTC call inside the WKWebView dies when the user leaves the app: WebKit stops the camera at once and
/// suspends the page ~20 s later (no sound either way), and iOS refuses the floating window because the app itself is
/// not doing any call audio. So in the app the call's media runs here, in Google's WebRTC engine: our own process plays
/// and records the call audio (kept alive in the background by the audio / voip background modes), the camera keeps
/// running while multitasking (iOS 18+), and the partner's video goes into the system picture-in-picture window.
///
/// The page still does everything else: the call screen, buttons, Firestore signalling (offer / answer SDP), ringing.
/// It talks to this class through the "hkrtc" message handler ({op, id, ...}); replies go to window.__hkRtcCb(id, r)
/// and events (connection state, partner video, audio bytes, hang-up) to window.__hkRtcEv(e).
/// The videos are native views kept on the page's <video> boxes: the full-screen one UNDER the page (the page is
/// transparent there and draws the buttons on top), the small self-view and the in-app floating window OVER it.
/// Native views never take touches, so dragging / tapping still goes to the page.
final class HKCall: NSObject {
    static let shared = HKCall()
    /// app in front (frames for the in-app views and the filters are skipped in the background)
    static var appActive = true
    weak var webView: WKWebView?
    /// a native call is open (the audio session must then be the call's own, not mixable)
    private(set) var active = false
    private(set) var video = false
    /// this call's audio session belongs to CallKit (an incoming call shown on the system call screen, HKCallKit)
    private var ckAudio = false

    private lazy var factory: RTCPeerConnectionFactory = {
        RTCInitializeSSL()
        #if targetEnvironment(simulator)
        // the simulator's call-audio unit hangs (it can't reach the Mac's microphone): test video / connection only there
        RTCAudioSession.sharedInstance().useManualAudio = true
        RTCAudioSession.sharedInstance().isAudioEnabled = false
        #endif
        return RTCPeerConnectionFactory(encoderFactory: RTCDefaultVideoEncoderFactory(), decoderFactory: RTCDefaultVideoDecoderFactory())
    }()
    private var pc: RTCPeerConnection?
    /// WebRTC calls block until its own threads finish (starting the audio can take a while): never on the main thread
    private let q = DispatchQueue(label: "hk.rtc")
    private var aTrack: RTCAudioTrack?
    private var vSource: RTCVideoSource?
    private var vTrack: RTCVideoTrack?
    private var capturer: RTCCameraVideoCapturer?
    private let fx = HKFx()
    private var dc: RTCDataChannel?
    private var dcWasOpen = false
    private var remoteVideo: RTCVideoTrack?
    let rHub = HKFrameHub(), lHub = HKFrameHub()
    private var face = "user"
    private var camWanted = true
    /// screen sharing: its own picture source and track, in the camera's place while it runs
    private var sSource: RTCVideoSource?
    private var sTrack: RTCVideoTrack?
    private var sCap: RTCVideoCapturer?
    private var sharing = false
    /// the partner's camera is off and no screen comes from there: no floating window with a black picture
    private var partnerPic = true
    private var gatherWait: [() -> Void] = []
    private var statsTimer: Timer?
    private var downSince: Date?
    private var state = "new"
    private let under = UIView(), over = UIView()
    private var views: [String: HKVideoView] = [:]
    private var bg = false
    private let pip = HKCallPip()
    private var obs: [NSObjectProtocol] = []
    #if targetEnvironment(simulator)
    private var pattern: HKPattern?
    #endif

    private override init() {
        super.init()
        let nc = NotificationCenter.default
        obs.append(nc.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            HKCall.appActive = true
            guard let self = self, self.active else { return }
            CallPip.log("HKRTC active again state=\(self.state)")
            // a call answered on the lock screen: the page was asleep and may not have placed the videos yet
            if self.video { self.event(["t": "vs"]) }
        })
        obs.append(nc.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { _ in HKCall.appActive = false })
        obs.append(nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            HKCall.appActive = false
            guard let self = self, self.active else { return }
            let s = AVAudioSession.sharedInstance()
            CallPip.log("HKRTC background state=\(self.state) cat=\(s.category.rawValue) mode=\(s.mode.rawValue) opts=\(s.categoryOptions.rawValue) pip=\(self.pip.status)")
            // pulling down Notification Center also sends the app to the background, but iOS does not open the
            // floating window by itself then (only when going to the Home Screen), and without it the camera stops:
            // open it ourselves so the video keeps going both ways
            if self.video { self.pip.startIfNeeded() }
        })
    }

    // MARK: page messages

    func handle(_ b: [String: Any]) {
        let op = b["op"] as? String ?? ""
        let id = b["id"]
        let done: ([String: Any]) -> Void = { [weak self] r in self?.reply(id, r) }
        switch op {
        case "open": open(b, done: done)
        case "offer": offer(restart: b["restart"] as? Bool ?? false, done: done)
        case "answer": answer(done: done)
        case "remote": remote(b, done: done)
        case "mute": aTrack?.isEnabled = !(b["on"] as? Bool ?? false); done(["ok": true])
        case "cam": setCam(b["on"] as? Bool ?? true); done(["ok": true])
        case "camon": openCam(b["face"] as? String ?? "user", done: done)
        case "vid": addVideo(done: done)
        case "scr": screen(b["on"] as? Bool ?? false, done: done)
        case "rcam": partnerPicture(b["on"] as? Bool ?? true); done(["ok": true])
        case "flip": face = b["face"] as? String ?? "user"; if camWanted && !sharing { startCamera() }; done(["ok": true])
        case "fx": fx.setEffect(b["fx"] as? String ?? ""); done(["ok": true])
        case "views": layoutViews(b)
        case "lab": views["callflv"]?.label = b["t"] as? String
        case "close": close(); done(["ok": true])
        default: done(["err": "op"])
        }
    }

    private func reply(_ id: Any?, _ r: [String: Any]) {
        guard let id = id, !(id is NSNull) else { return }
        js("window.__hkRtcCb&&window.__hkRtcCb(\(Self.json(id)),\(Self.json(r)))")
    }

    private func event(_ e: [String: Any]) { js("window.__hkRtcEv&&window.__hkRtcEv(\(Self.json(e)))") }

    private func js(_ s: String) {
        if Thread.isMainThread { webView?.evaluateJavaScript(s, completionHandler: nil) }
        else { DispatchQueue.main.async { self.webView?.evaluateJavaScript(s, completionHandler: nil) } }
    }

    private static func json(_ o: Any) -> String {
        if let s = o as? String { return json([s]).dropFirst().dropLast().description }
        guard JSONSerialization.isValidJSONObject(o), let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else {
            return (o as? NSNumber)?.stringValue ?? "null"
        }
        return s
    }

    // MARK: open / close

    private func open(_ b: [String: Any], done: @escaping ([String: Any]) -> Void) {
        if active { close() }
        video = b["video"] as? Bool ?? false
        face = b["face"] as? String ?? "user"
        camWanted = !(b["camOff"] as? Bool ?? false)
        let mute = b["mute"] as? Bool ?? false
        let ice = (b["ice"] as? [[String: Any]] ?? []).compactMap { s -> RTCIceServer? in
            let urls = (s["urls"] as? [String]) ?? ((s["urls"] as? String).map { [$0] } ?? [])
            guard !urls.isEmpty else { return nil }
            return RTCIceServer(urlStrings: urls, username: s["username"] as? String, credential: s["credential"] as? String)
        }
        Self.access(.audio) { micOK in
            guard micOK else { done(["err": "mic"]); return }
            let fin: (Bool) -> Void = { camOK in
                let cam = self.video && camOK
                guard self.build(ice: ice, cam: cam, mute: mute) else { done(["err": "pc"]); return }
                CallPip.log("HKRTC open video=\(self.video) cam=\(cam) ice=\(ice.count)")
                done(["ok": true, "cam": cam])
            }
            if self.video { Self.access(.video, fin) } else { fin(false) }
        }
    }

    private static func access(_ t: AVMediaType, _ cb: @escaping (Bool) -> Void) {
        switch AVCaptureDevice.authorizationStatus(for: t) {
        case .authorized: cb(true)
        case .notDetermined: AVCaptureDevice.requestAccess(for: t) { ok in DispatchQueue.main.async { cb(ok) } }
        default: cb(false)
        }
    }

    private func build(ice: [RTCIceServer], cam: Bool, mute: Bool) -> Bool {
        configureAudio()
        let cfg = RTCConfiguration()
        cfg.iceServers = ice
        cfg.sdpSemantics = .unifiedPlan
        cfg.bundlePolicy = .maxBundle
        cfg.rtcpMuxPolicy = .require
        cfg.continualGatheringPolicy = .gatherOnce
        let cons = RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: ["DtlsSrtpKeyAgreement": "true"])
        guard let pc = factory.peerConnection(with: cfg, constraints: cons, delegate: self) else { return false }
        self.pc = pc
        active = true
        HKRec.shared.callStarting()
        state = "new"
        downSince = nil
        partnerPic = true
        let asrc = factory.audioSource(with: RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil))
        let at = factory.audioTrack(with: asrc, trackId: "a0")
        at.isEnabled = !mute
        pc.add(at, streamIds: ["hk"])
        aTrack = at
        if video {
            if cam {
                let vt = makeCamTrack()
                vt.isEnabled = camWanted
                pc.add(vt, streamIds: ["hk"])
                if camWanted { startCamera() }
            } else {
                _ = pc.addTransceiver(of: .video)  // no camera: still receive the partner's video
            }
        }
        // hang-up signal that works even while the page is asleep in the background (the web side has the same channel)
        let dcc = RTCDataChannelConfiguration()
        dcc.isNegotiated = true
        dcc.channelId = 7
        dc = pc.dataChannel(forLabel: "hk", configuration: dcc)
        dc?.delegate = self
        dcWasOpen = false
        aSent = -1; aRecv = -1; aSamp = -1; aStall = 0; aKicks = 0; aLogN = 0
        statsTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.tick() }
        return true
    }

    /// The call's audio session: phone-call style (echo cancelling), NOT mixable: iOS then treats the app as being in a
    /// call, keeps it running in the background and lets the floating video window start by itself.
    private func configureAudio() {
        let c = RTCAudioSessionConfiguration.webRTC()
        c.category = AVAudioSession.Category.playAndRecord.rawValue
        c.mode = AVAudioSession.Mode.voiceChat.rawValue
        c.categoryOptions = [.allowBluetooth, .allowBluetoothA2DP]
        RTCAudioSessionConfiguration.setWebRTC(c)
        // a call on the system call screen: CallKit activates the audio session (HKCallKit didActivate) and only then
        // may WebRTC start its audio; activating it ourselves first can leave the call silent
        let ck = HKCallKit.shared.managesAudio
        ckAudio = ck
        #if !targetEnvironment(simulator)
        let r = RTCAudioSession.sharedInstance()
        r.useManualAudio = ck
        if ck { r.isAudioEnabled = HKCallKit.shared.audioOn }
        #endif
        CallPip.log("HKRTC audio callkit=\(ck) on=\(HKCallKit.shared.audioOn)")
        q.async {
            let s = RTCAudioSession.sharedInstance()
            s.lockForConfiguration()
            do { if ck { try s.setConfiguration(c) } else { try s.setConfiguration(c, active: true) } } catch { CallPip.log("HKRTC audio config error \(error)") }
            s.unlockForConfiguration()
        }
    }

    /// CallKit answers a call: set the call's audio category now (without activating it: CallKit does that next)
    static func prepareCallKitAudio() {
        let c = RTCAudioSessionConfiguration.webRTC()
        c.category = AVAudioSession.Category.playAndRecord.rawValue
        c.mode = AVAudioSession.Mode.voiceChat.rawValue
        c.categoryOptions = [.allowBluetooth, .allowBluetoothA2DP]
        let s = RTCAudioSession.sharedInstance()
        s.lockForConfiguration()
        do { try s.setConfiguration(c) } catch { CallPip.log("HKRTC callkit audio config error \(error)") }
        s.unlockForConfiguration()
    }

    func close() {
        guard pc != nil || active else { return }
        CallPip.log("HKRTC close state=\(state)")
        let ck = ckAudio
        ckAudio = false
        if let d = dc { q.async { if d.readyState == .open { d.sendData(RTCDataBuffer(data: Data("bye".utf8), isBinary: false)) } } }
        statsTimer?.invalidate(); statsTimer = nil
        pip.disable()
        capturer?.stopCapture(); capturer = nil
        #if targetEnvironment(simulator)
        pattern?.stop(); pattern = nil
        #endif
        vTrack?.remove(lHub)
        remoteVideo?.remove(rHub)
        dc?.delegate = nil
        let p = pc, d = dc
        pc = nil; dc = nil
        // give the "bye" a moment to leave before the connection closes
        q.asyncAfter(deadline: .now() + 0.25) {
            d?.close()
            p?.close()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                guard !self.active else { return }
                self.q.async {
                    let s = RTCAudioSession.sharedInstance()
                    s.lockForConfiguration()
                    // a CallKit call: CallKit deactivates the session itself when the call ends
                    if !ck { try? s.setActive(false) }
                    s.unlockForConfiguration()
                    #if !targetEnvironment(simulator)
                    if ck { DispatchQueue.main.async { if !self.active { s.isAudioEnabled = false; s.useManualAudio = false } } }
                    #endif
                }
                // the call is over: back to sounds that mix with the user's music
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { if !self.active { HKAudioMode.apply() } }
            }
        }
        aTrack = nil; vTrack = nil; vSource = nil; remoteVideo = nil; fx.source = nil
        active = false
        sharing = false; sTrack = nil; sSource = nil; sCap = nil
        HKScreen.shared.onFrame = nil
        HKScreen.shared.stop()
        state = "closed"
        let w = gatherWait; gatherWait = []; w.forEach { $0() }
        layoutViews(["bg": false, "list": [[String: Any]]()])
        HKCallKit.shared.mediaClosed()
    }

    /// the partner hung up (or vanished) while the page may be asleep: stop the media now, tell the page
    private func remoteGone(_ why: String) {
        guard active else { return }
        CallPip.log("HKRTC remote gone: \(why)")
        close()
        event(["t": "bye", "why": why])
    }

    // MARK: camera

    private func startCamera() {
        guard vSource != nil else { return }
        #if targetEnvironment(simulator)
        if RTCCameraVideoCapturer.captureDevices().isEmpty {
            if pattern == nil { pattern = HKPattern(fx) }
            return
        }
        #endif
        let pos: AVCaptureDevice.Position = face == "environment" ? .back : .front
        let devs = RTCCameraVideoCapturer.captureDevices()
        guard let dev = devs.first(where: { $0.position == pos }) ?? devs.first else { return }
        let cap: RTCCameraVideoCapturer
        if let c = capturer { cap = c } else {
            cap = RTCCameraVideoCapturer(delegate: fx)
            // keep the camera running while the user is in another app (iOS 18+, voip background mode)
            if #available(iOS 16.0, *) {
                let s = cap.captureSession
                if s.isMultitaskingCameraAccessSupported {
                    s.beginConfiguration(); s.isMultitaskingCameraAccessEnabled = true; s.commitConfiguration()
                }
                CallPip.log("HKRTC multitasking camera supported=\(s.isMultitaskingCameraAccessSupported)")
            }
            capturer = cap
        }
        let want = cap.preferredOutputPixelFormat()
        var best: AVCaptureDevice.Format?
        var bestD = Int.max
        for f in RTCCameraVideoCapturer.supportedFormats(for: dev) {
            let d = CMVideoFormatDescriptionGetDimensions(f.formatDescription)
            // 720p (was 540p: the partner saw a soft picture, more so full screen on a big phone)
            var diff = abs(Int(d.width) * Int(d.height) - 1280 * 720)
            if CMFormatDescriptionGetMediaSubType(f.formatDescription) != want { diff += 1 }
            if diff < bestD { bestD = diff; best = f }
        }
        guard let fmt = best else { return }
        let maxFps = fmt.videoSupportedFrameRateRanges.map { $0.maxFrameRate }.max() ?? 24
        cap.startCapture(with: dev, format: fmt, fps: Int(min(30, maxFps))) { err in
            if let e = err { CallPip.log("HKRTC camera error \(e)") }
        }
    }

    private func setCam(_ on: Bool) {
        camWanted = on
        vTrack?.isEnabled = on
        if on { if !sharing { startCamera() } } else { stopCamera() }
    }

    private func stopCamera() {
        capturer?.stopCapture()
        #if targetEnvironment(simulator)
        pattern?.stop(); pattern = nil
        #endif
    }

    private func makeCamTrack() -> RTCVideoTrack {
        if let t = vTrack { return t }
        let src = factory.videoSource()
        fx.source = src
        let vt = factory.videoTrack(with: src, trackId: "v0")
        vt.add(lHub)
        vSource = src
        vTrack = vt
        return vt
    }

    // MARK: voice call -> video call (2026-12-22)

    /// the camera opens in the middle of a call (a voice call that becomes a video call, or it was off / not allowed before)
    private func openCam(_ f: String, done: @escaping ([String: Any]) -> Void) {
        guard let p = pc else { done(["err": "closed"]); return }
        Self.access(.video) { ok in
            guard self.pc === p else { done(["err": "closed"]); return }
            guard ok else { done(["ok": true, "cam": false]); return }
            self.video = true
            self.face = f
            self.camWanted = true
            self.makeCamTrack().isEnabled = true
            if !self.sharing { self.startCamera() }
            self.wireVideo(p) { done(["ok": true, "cam": true]) }
            CallPip.log("HKRTC camera opened during the call")
        }
    }

    /// the caller's side: the call gets a video line (the page then sends a new offer)
    private func addVideo(done: @escaping ([String: Any]) -> Void) {
        guard let p = pc else { done(["err": "closed"]); return }
        video = true
        q.async {
            if !p.transceivers.contains(where: { $0.mediaType == .video && !$0.isStopped }) {
                let i = RTCRtpTransceiverInit()
                i.direction = .sendRecv
                i.streamIds = ["hk"]
                _ = p.addTransceiver(of: .video, init: i)
            }
            DispatchQueue.main.async { self.wireVideo(p) { done(["ok": true]) } }
        }
    }

    /// what this phone sends on the call's video line: the shared screen, else the camera, else nothing
    private func wireVideo(_ p: RTCPeerConnection, _ then: (() -> Void)? = nil) {
        guard pc === p, video else { then?(); return }
        let t: RTCVideoTrack? = sharing ? sTrack : vTrack
        q.async {
            let all = p.transceivers.filter { $0.mediaType == .video && !$0.isStopped }
            if let x = all.first(where: { !$0.mid.isEmpty }) ?? all.first {
                if x.direction != .sendRecv { var e: NSError?; x.setDirection(.sendRecv, error: &e); if let e = e { CallPip.log("HKRTC direction error \(e)") } }
                if x.sender.track !== t && x.sender.track?.trackId != t?.trackId { x.sender.track = t }
            }
            DispatchQueue.main.async { if self.pc === p { self.capVideo(p) }; then?() }
        }
    }

    // MARK: screen sharing (the extension's pictures: HKScreen.swift)

    /// on: wait for the screen and show iOS's sheet, where the user starts it. off: stop.
    private func screen(_ on: Bool, done: @escaping ([String: Any]) -> Void) {
        guard active, pc != nil else { done(["err": "closed"]); return }
        guard on else { HKScreen.shared.stop(); done(["ok": true]); return }
        let h = HKScreen.shared
        h.onState = { [weak self] live in self?.sharingChanged(live) }
        if sTrack == nil {
            let src = factory.videoSource(forScreenCast: true)
            let t = factory.videoTrack(with: src, trackId: "s0")
            sSource = src; sTrack = t; sCap = RTCVideoCapturer(delegate: src)
        }
        let src = sSource, cap = sCap
        h.onFrame = { pb, rot in
            guard let src = src, let cap = cap else { return }
            let r: RTCVideoRotation = rot == 90 ? ._90 : rot == 180 ? ._180 : rot == 270 ? ._270 : ._0
            src.capturer(cap, didCapture: RTCVideoFrame(buffer: RTCCVPixelBuffer(pixelBuffer: pb), rotation: r, timeStampNs: Int64(CACurrentMediaTime() * 1e9)))
        }
        guard h.listen() else { CallPip.log("HKSCR cannot listen"); done(["err": "listen"]); return }
        if let v = webView { h.ask(in: v) }
        CallPip.log("HKSCR waiting for the screen")
        done(["ok": true])
    }

    private func sharingChanged(_ on: Bool) {
        guard active, let p = pc, on != sharing else { return }
        sharing = on
        CallPip.log("HKSCR sharing=\(on)")
        if on { video = true; stopCamera() } else {
            HKScreen.shared.stop()
            if camWanted && vTrack != nil { startCamera() }
        }
        wireVideo(p)
        // the partner's app hears it at once, also while this page sleeps in the background; the call's record follows
        say(on ? "scr1" : "scr0")
        event(["t": "scr", "on": on])
    }

    private func say(_ m: String) {
        guard let d = dc else { return }
        q.async { if d.readyState == .open { d.sendData(RTCDataBuffer(data: Data(m.utf8), isBinary: false)) } }
    }

    private func partnerPicture(_ on: Bool) {
        guard on != partnerPic else { return }
        partnerPic = on
        if !on { pip.disable() } else if active, video, remoteVideo != nil, state == "connected" { pip.enable(rHub) }
    }

    // MARK: offer / answer

    private func offer(restart: Bool, done: @escaping ([String: Any]) -> Void) {
        guard let pc = pc else { done(["err": "closed"]); return }
        q.async {
            if restart { pc.restartIce() }
            let cons = RTCMediaConstraints(mandatoryConstraints: restart ? ["IceRestart": "true"] : nil, optionalConstraints: nil)
            pc.offer(for: cons) { [weak self] sdp, err in
                guard let sdp = sdp else { DispatchQueue.main.async { done(["err": err?.localizedDescription ?? "offer"]) }; return }
                self?.setLocal(pc, sdp, gather: restart ? 1.5 : 2.0, done: done)
            }
        }
    }

    private func answer(done: @escaping ([String: Any]) -> Void) {
        guard let pc = pc else { done(["err": "closed"]); return }
        wireVideo(pc) { self.makeAnswer(pc, done: done) }
    }

    private func makeAnswer(_ pc: RTCPeerConnection, done: @escaping ([String: Any]) -> Void) {
        q.async {
            pc.answer(for: RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil)) { [weak self] sdp, err in
                guard let sdp = sdp else { DispatchQueue.main.async { done(["err": err?.localizedDescription ?? "answer"]) }; return }
                self?.setLocal(pc, sdp, gather: 2.0, done: done)
            }
        }
    }

    private func setLocal(_ pc: RTCPeerConnection, _ sdp: RTCSessionDescription, gather: Double, done: @escaping ([String: Any]) -> Void) {
        q.async { pc.setLocalDescription(sdp) { [weak self] err in
            DispatchQueue.main.async {
                guard let self = self, self.pc === pc else { done(["err": "closed"]); return }
                if let err = err { done(["err": err.localizedDescription]); return }
                self.capVideo(pc)
                self.waitGather(gather) {
                    guard let d = pc.localDescription else { done(["err": "nodesc"]); return }
                    done(["type": RTCSessionDescription.string(for: d.type), "sdp": d.sdp])
                }
            }
        } }
    }

    private func remote(_ b: [String: Any], done: @escaping ([String: Any]) -> Void) {
        guard let pc = pc, let t = b["type"] as? String, let s = b["sdp"] as? String else { done(["err": "closed"]); return }
        let d = RTCSessionDescription(type: RTCSessionDescription.type(for: t), sdp: s)
        q.async {
            pc.setRemoteDescription(d) { err in
                DispatchQueue.main.async { done(err.map { ["err": $0.localizedDescription] } ?? ["ok": true]) }
            }
        }
    }

    /// the whole SDP with all candidates goes through Firestore at once (like the web version): wait for gathering
    private func waitGather(_ timeout: Double, _ cb: @escaping () -> Void) {
        var fired = false
        let run = { if !fired { fired = true; cb() } }
        if pc?.iceGatheringState == .complete { run(); return }
        gatherWait.append(run)
        DispatchQueue.main.asyncAfter(deadline: .now() + timeout, execute: run)
    }

    /// same limits as the web version: up to 2.5 Mbps, 30 fps (was 900 kbps / 24 fps, which kept 720p blurry).
    /// The estimate also starts at 1 Mbps instead of WebRTC's ~300 kbps, so the picture is sharp from the first
    /// seconds; on a weak network WebRTC still lowers it by itself.
    private func capVideo(_ pc: RTCPeerConnection) {
        q.async {
            for s in pc.senders where s.track?.kind == kRTCMediaStreamTrackKindVideo {
                let p = s.parameters
                for e in p.encodings { e.maxBitrateBps = 2_500_000; e.maxFramerate = 30 }
                s.parameters = p
            }
            if self.video { _ = pc.setBweMinBitrateBps(nil, currentBitrateBps: 1_000_000, maxBitrateBps: 3_000_000) }
        }
    }

    // MARK: every second

    private func tick() {
        guard let pc = pc else { return }
        // the partner's connection has been down for 2 minutes and the page cannot act (background): end it
        if state == "failed" || state == "disconnected" {
            if downSince == nil { downSince = Date() }
            if !HKCall.appActive, let d = downSince, Date().timeIntervalSince(d) > 120 { remoteGone("timeout"); return }
        } else { downSince = nil }
        guard HKCall.appActive else { return }
        q.async { pc.statistics { [weak self] rep in
            var b = 0, sent = 0, recv = 0, samp = -1
            for (_, s) in rep.statistics where (s.values["kind"] as? String) == "audio" {
                let n = { (k: String) in (s.values[k] as? NSNumber)?.intValue ?? 0 }
                if s.type == "inbound-rtp" {
                    b += n("bytesReceived"); recv += n("packetsReceived")
                    if s.values["totalSamplesReceived"] != nil { samp = max(samp, 0) + n("totalSamplesReceived") }
                } else if s.type == "outbound-rtp" { sent += n("packetsSent") }
            }
            DispatchQueue.main.async { self?.event(["t": "ab", "b": b]); self?.audioCheck(sent: sent, recv: recv, samp: samp) }
        } }
    }

    // MARK: call audio watchdog
    // 2026-12-20 (Hassan: "in a video call sometimes there is no sound"; his phone's log showed a call whose audio never
    // started). Every second while connected: our microphone must be sending packets, and the partner's sound that
    // arrives must be played (its sample count grows). 3 s stuck -> the call's audio is restarted (at most 5 times).
    private var aSent = -1, aRecv = -1, aSamp = -1, aStall = 0, aKicks = 0, aLogN = 0

    private func audioCheck(sent: Int, recv: Int, samp: Int) {
        guard active, pc != nil, state == "connected" else { aSent = -1; aRecv = -1; aSamp = -1; aStall = 0; return }
        let muted = aTrack.map { !$0.isEnabled } ?? true
        let sendStuck = !muted && aSent >= 0 && sent <= aSent
        let playStuck = samp >= 0 && aSamp >= 0 && aRecv >= 0 && recv > aRecv + 10 && samp <= aSamp
        aSent = sent; aRecv = recv; aSamp = samp
        aLogN += 1
        if aLogN % 15 == 1 { CallPip.log("HKRTC audio sent=\(sent) recv=\(recv) samples=\(samp) muted=\(muted)") }
        aStall = (sendStuck || playStuck) ? aStall + 1 : 0
        guard aStall >= 3, aKicks < 5 else { return }
        aStall = 0
        aKicks += 1
        kickAudio(sendStuck ? "mic not sending" : "partner sound not playing")
    }

    /// restart the call's audio: the session active again in the call's category, WebRTC's audio unit stopped and started
    private func kickAudio(_ why: String) {
        let ck = ckAudio
        let ses = AVAudioSession.sharedInstance()
        CallPip.log("HKRTC audio kick #\(aKicks) (\(why)) ck=\(ck) cat=\(ses.category.rawValue) mode=\(ses.mode.rawValue) in=\(ses.currentRoute.inputs.first?.portType.rawValue ?? "-") other=\(ses.isOtherAudioPlaying)")
        #if !targetEnvironment(simulator)
        if ck && !HKCallKit.shared.audioOn { CallPip.log("HKRTC audio kick skipped: CallKit has not given the audio yet"); return }
        let c = RTCAudioSessionConfiguration.webRTC()
        c.category = AVAudioSession.Category.playAndRecord.rawValue
        c.mode = AVAudioSession.Mode.voiceChat.rawValue
        c.categoryOptions = [.allowBluetooth, .allowBluetoothA2DP]
        q.async {
            let r = RTCAudioSession.sharedInstance()
            r.lockForConfiguration()
            do { try r.setConfiguration(c) } catch { CallPip.log("HKRTC audio kick config error \(error)") }
            // straight to AVAudioSession: RTCAudioSession counts its own activations and would skip this if it thinks
            // the session is still on (something else may have switched it off under it)
            if !ck { do { try AVAudioSession.sharedInstance().setActive(true) } catch { CallPip.log("HKRTC audio kick activate error \(error)") } }
            r.unlockForConfiguration()
            DispatchQueue.main.async {
                guard self.active else { return }
                r.useManualAudio = true
                r.isAudioEnabled = false
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) {
                    guard self.active else { return }
                    r.isAudioEnabled = true
                    if !ck { r.useManualAudio = false }
                    CallPip.log("HKRTC audio restarted")
                }
            }
        }
        #endif
    }

    // MARK: video views

    private func ensureContainers(_ wv: WKWebView) {
        guard under.superview == nil else { return }
        for v in [under, over] {
            v.isUserInteractionEnabled = false
            v.frame = wv.bounds
            v.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            v.backgroundColor = .clear
        }
        wv.insertSubview(under, at: 0)
        wv.addSubview(over)
        pip.host = wv
    }

    private static let navy = UIColor(red: 0x1a/255.0, green: 0x20/255.0, blue: 0x52/255.0, alpha: 1)

    private func layoutViews(_ b: [String: Any]) {
        guard let wv = webView else { return }
        ensureContainers(wv)
        wv.bringSubviewToFront(over)
        let bgOn = (b["bg"] as? Bool ?? false) && active
        if bgOn != bg {
            bg = bgOn
            // full-screen video call: the page is transparent, the video is drawn under it
            wv.backgroundColor = bgOn ? .clear : Self.navy
            wv.scrollView.backgroundColor = bgOn ? .clear : Self.navy
        }
        // black behind the video, fading in / out with the call screen (the videos carry their own opacity)
        under.backgroundColor = bgOn ? UIColor.black.withAlphaComponent(CGFloat(Self.num(b["bga"], 1))) : .clear
        let list = b["list"] as? [[String: Any]] ?? []
        var seen = Set<String>()
        for d in list {
            guard let k = d["k"] as? String else { continue }
            seen.insert(k)
            let v = views[k] ?? { let n = HKVideoView(); views[k] = n; return n }()
            let host = (d["o"] as? Bool ?? false) ? over : under
            if v.superview !== host { host.addSubview(v) }
            host.bringSubviewToFront(v)
            let src = active ? (d["s"] as? String ?? "") : ""
            v.attach(src == "r" ? rHub : src == "l" ? lHub : nil)
            v.frame = CGRect(x: Self.num(d["x"]), y: Self.num(d["y"]), width: Self.num(d["w"]), height: Self.num(d["h"]))
            v.alpha = CGFloat(Self.num(d["a"], 1))
            v.isHidden = src.isEmpty || v.alpha < 0.01 || v.frame.width < 2 || v.frame.height < 2
            v.mirror = d["m"] as? Bool ?? false
            v.whole = d["c"] as? Bool ?? false
            v.layer.cornerRadius = CGFloat(Self.num(d["r"]))
            v.layer.borderWidth = CGFloat(Self.num(d["bw"]))
            v.layer.borderColor = UIColor(white: 1, alpha: CGFloat(Self.num(d["ba"]))).cgColor
            v.showsBadge = d["fl"] as? Bool ?? false
            if let t = d["lab"] as? String { v.label = t }
        }
        for (k, v) in views where !seen.contains(k) { v.isHidden = true; v.attach(nil) }
    }

    private static func num(_ v: Any?, _ def: Double = 0) -> Double { (v as? NSNumber)?.doubleValue ?? def }

    private func remoteVideoStarted(_ t: RTCVideoTrack) {
        guard active, remoteVideo !== t else { return }
        remoteVideo?.remove(rHub)
        remoteVideo = t
        t.add(rHub)
        CallPip.log("HKRTC partner video")
        event(["t": "rv"])
        if state == "connected", partnerPic { pip.enable(rHub) }
    }
}

extension HKCall: RTCPeerConnectionDelegate {
    func peerConnection(_ peerConnection: RTCPeerConnection, didChange stateChanged: RTCSignalingState) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didAdd stream: RTCMediaStream) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didRemove stream: RTCMediaStream) {}
    func peerConnectionShouldNegotiate(_ peerConnection: RTCPeerConnection) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceConnectionState) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didGenerate candidate: RTCIceCandidate) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didRemove candidates: [RTCIceCandidate]) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didOpen dataChannel: RTCDataChannel) {}

    func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceGatheringState) {
        guard newState == .complete else { return }
        DispatchQueue.main.async {
            guard self.pc === peerConnection else { return }
            let w = self.gatherWait; self.gatherWait = []; w.forEach { $0() }
        }
    }

    func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCPeerConnectionState) {
        let s: String
        switch newState {
        case .new: s = "new"
        case .connecting: s = "connecting"
        case .connected: s = "connected"
        case .disconnected: s = "disconnected"
        case .failed: s = "failed"
        case .closed: s = "closed"
        @unknown default: s = "new"
        }
        DispatchQueue.main.async {
            guard self.pc === peerConnection else { return }
            self.state = s
            CallPip.log("HKRTC state \(s) active=\(HKCall.appActive)")
            if s == "connected", self.video, self.remoteVideo != nil, self.partnerPic { self.pip.enable(self.rHub) }
            self.event(["t": "state", "s": s])
            HKCallKit.shared.mediaState(s)
        }
    }

    func peerConnection(_ peerConnection: RTCPeerConnection, didStartReceivingOn transceiver: RTCRtpTransceiver) {
        guard transceiver.mediaType == .video, let t = transceiver.receiver.track as? RTCVideoTrack else { return }
        DispatchQueue.main.async {
            guard self.pc === peerConnection else { return }
            self.remoteVideoStarted(t)
        }
    }
}

extension HKCall: RTCDataChannelDelegate {
    func dataChannelDidChangeState(_ dataChannel: RTCDataChannel) {
        let st = dataChannel.readyState
        DispatchQueue.main.async {
            guard self.dc === dataChannel else { return }
            if st == .open { self.dcWasOpen = true }
            // the partner closed the call (their side closes the channel when hanging up)
            if st == .closed && self.dcWasOpen { self.remoteGone("closed") }
        }
    }

    func dataChannel(_ dataChannel: RTCDataChannel, didReceiveMessageWith buffer: RTCDataBuffer) {
        let m = String(data: buffer.data, encoding: .utf8) ?? ""
        guard ["bye", "scr1", "scr0"].contains(m) else { return }
        DispatchQueue.main.async {
            guard self.dc === dataChannel else { return }
            if m == "bye" { self.remoteGone("bye") } else { self.event(["t": "rscr", "on": m == "scr1"]) }
        }
    }
}

// MARK: - frames

/// Hands each video frame to the views showing that video (in-app views only while the app is in front;
/// the floating window always).
final class HKFrameHub: NSObject, RTCVideoRenderer {
    private struct Weak { weak var v: HKVideoView? }
    private let lock = NSLock()
    private var sinks: [Weak] = []

    func add(_ v: HKVideoView) {
        lock.lock(); sinks.removeAll { $0.v == nil || $0.v === v }; sinks.append(Weak(v: v)); lock.unlock()
    }
    func remove(_ v: HKVideoView) {
        lock.lock(); sinks.removeAll { $0.v == nil || $0.v === v }; lock.unlock()
    }
    func setSize(_ size: CGSize) {}
    func renderFrame(_ frame: RTCVideoFrame?) {
        guard let f = frame else { return }
        lock.lock(); let vs = sinks.compactMap { $0.v }; lock.unlock()
        let fg = HKCall.appActive
        var sb: CMSampleBuffer?
        for v in vs where fg || v.keepsRunning {
            if sb == nil { sb = HKVideoView.sampleBuffer(f) }
            guard let b = sb else { return }
            v.show(b, rot: f.rotation, size: CGSize(width: Int(f.width), height: Int(f.height)))
        }
    }
}

/// A video picture: an AVSampleBufferDisplayLayer (drawn by the system, so it also works inside the floating window
/// while the app is in the background), turned upright, filling its box like object-fit:cover, optionally mirrored.
final class HKVideoView: UIView {
    let dl = AVSampleBufferDisplayLayer()
    /// keep showing frames while the app is in the background (the floating window)
    var keepsRunning = false
    var mirror = false { didSet { if mirror != oldValue { setNeedsLayout() } } }
    /// show the whole picture (a shared screen) instead of filling the box
    var whole = false { didSet { if whole != oldValue { dl.videoGravity = whole ? .resizeAspect : .resizeAspectFill } } }
    /// upright size of the video, when it changes
    var onSize: ((CGSize) -> Void)?
    private weak var hub: HKFrameHub?
    private var rot: RTCVideoRotation = ._0
    private var lastSize = CGSize.zero
    private let plock = NSLock()
    private var pending: CMSampleBuffer?
    private var pRot: RTCVideoRotation = ._0
    private var pSize = CGSize.zero
    private var scheduled = false
    // in-app floating window: call time on top, "open" icon in the corner (the page's own ones are under this view)
    private var pill: UILabel?
    private var icon: UIImageView?
    var showsBadge = false { didSet { if showsBadge != oldValue { setupBadge() } } }
    var label: String? { didSet { if label != oldValue { pill?.text = label.map { "  \($0)  " }; pill?.isHidden = (label ?? "").isEmpty; setNeedsLayout() } } }

    init() {
        super.init(frame: .zero)
        backgroundColor = .black
        clipsToBounds = true
        isUserInteractionEnabled = false
        dl.videoGravity = .resizeAspectFill
        layer.addSublayer(dl)
    }
    required init?(coder: NSCoder) { fatalError() }

    func attach(_ h: HKFrameHub?) {
        if h === hub { return }
        hub?.remove(self)
        hub = h
        h?.add(self)
        if h == nil { flushImage() }
    }

    func flushImage() {
        if #available(iOS 17.0, *) { dl.sampleBufferRenderer.flush(removingDisplayedImage: true, completionHandler: nil) } else { dl.flushAndRemoveImage() }
    }

    /// any thread; only the newest frame is kept until the main thread draws it
    func show(_ sb: CMSampleBuffer, rot r: RTCVideoRotation, size: CGSize) {
        plock.lock()
        pending = sb; pRot = r; pSize = size
        let go = !scheduled
        scheduled = true
        plock.unlock()
        if go { DispatchQueue.main.async { self.drawPending() } }
    }

    private func drawPending() {
        plock.lock()
        let sb = pending, r = pRot, sz = pSize
        pending = nil; scheduled = false
        plock.unlock()
        guard let b = sb else { return }
        if r != rot { rot = r; setNeedsLayout(); layoutIfNeeded() }
        let up = (r == ._90 || r == ._270) ? CGSize(width: sz.height, height: sz.width) : sz
        if up != lastSize { lastSize = up; onSize?(up) }
        if #available(iOS 17.0, *) {
            let rr = dl.sampleBufferRenderer
            if rr.status == .failed { rr.flush() }
            rr.enqueue(b)
        } else {
            if dl.status == .failed { dl.flush() }
            dl.enqueue(b)
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        let b = bounds
        let side = rot == ._90 || rot == ._270
        dl.bounds = CGRect(x: 0, y: 0, width: side ? b.height : b.width, height: side ? b.width : b.height)
        dl.position = CGPoint(x: b.midX, y: b.midY)
        let ang: CGFloat = rot == ._90 ? .pi / 2 : rot == ._180 ? .pi : rot == ._270 ? -.pi / 2 : 0
        dl.setAffineTransform(CGAffineTransform(scaleX: mirror ? -1 : 1, y: 1).rotated(by: ang))
        CATransaction.commit()
        if let p = pill {
            let s = p.sizeThatFits(CGSize(width: b.width - 12, height: 20))
            p.frame = CGRect(x: (b.width - s.width) / 2, y: 6, width: s.width, height: 19)
        }
        icon?.frame = CGRect(x: b.width - 30, y: b.height - 30, width: 24, height: 24)
    }

    private func setupBadge() {
        pill?.removeFromSuperview(); pill = nil
        icon?.removeFromSuperview(); icon = nil
        guard showsBadge else { return }
        let p = UILabel()
        p.font = .systemFont(ofSize: 11, weight: .heavy)
        p.textColor = .white
        p.backgroundColor = UIColor(white: 0, alpha: 0.45)
        p.layer.cornerRadius = 9.5
        p.clipsToBounds = true
        p.textAlignment = .center
        p.text = label.map { "  \($0)  " }
        p.isHidden = (label ?? "").isEmpty
        addSubview(p)
        pill = p
        let i = UIImageView(image: UIImage(systemName: "arrow.up.left.and.arrow.down.right", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .bold)))
        i.tintColor = .white
        i.contentMode = .center
        i.backgroundColor = UIColor(white: 0, alpha: 0.45)
        i.layer.cornerRadius = 12
        i.clipsToBounds = true
        addSubview(i)
        icon = i
        setNeedsLayout()
    }

    // MARK: frame -> sample buffer

    static func sampleBuffer(_ f: RTCVideoFrame) -> CMSampleBuffer? {
        let pb: CVPixelBuffer?
        if let c = f.buffer as? RTCCVPixelBuffer { pb = c.pixelBuffer } else { pb = nv12(f.buffer.toI420()) }
        guard let buf = pb else { return nil }
        var fmt: CMVideoFormatDescription?
        guard CMVideoFormatDescriptionCreateForImageBuffer(allocator: nil, imageBuffer: buf, formatDescriptionOut: &fmt) == noErr, let fd = fmt else { return nil }
        var timing = CMSampleTimingInfo(duration: .invalid, presentationTimeStamp: CMClockGetTime(CMClockGetHostTimeClock()), decodeTimeStamp: .invalid)
        var sb: CMSampleBuffer?
        guard CMSampleBufferCreateReadyWithImageBuffer(allocator: nil, imageBuffer: buf, formatDescription: fd, sampleTiming: &timing, sampleBufferOut: &sb) == noErr,
              let out = sb else { return nil }
        if let arr = CMSampleBufferGetSampleAttachmentsArray(out, createIfNecessary: true), CFArrayGetCount(arr) > 0 {
            let dict = unsafeBitCast(CFArrayGetValueAtIndex(arr, 0), to: CFMutableDictionary.self)
            CFDictionarySetValue(dict, Unmanaged.passUnretained(kCMSampleAttachmentKey_DisplayImmediately).toOpaque(),
                                 Unmanaged.passUnretained(kCFBooleanTrue).toOpaque())
        }
        return out
    }

    private static let poolLock = NSLock()
    private static var pool: CVPixelBufferPool?
    private static var poolDims = (0, 0)

    /// software-decoded video (VP8) comes as I420: copy it into an NV12 buffer the display layer can show
    private static func nv12(_ i: RTCI420BufferProtocol) -> CVPixelBuffer? {
        let w = Int(i.width), h = Int(i.height)
        guard w > 0, h > 0 else { return nil }
        poolLock.lock()
        if pool == nil || poolDims != (w, h) {
            let attrs: [String: Any] = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
                                        kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h,
                                        kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any]()]
            var p: CVPixelBufferPool?
            CVPixelBufferPoolCreate(nil, nil, attrs as CFDictionary, &p)
            pool = p; poolDims = (w, h)
        }
        let p = pool
        poolLock.unlock()
        guard let pl = p else { return nil }
        var out: CVPixelBuffer?
        guard CVPixelBufferPoolCreatePixelBuffer(nil, pl, &out) == kCVReturnSuccess, let pb = out else { return nil }
        CVPixelBufferLockBaseAddress(pb, [])
        defer { CVPixelBufferUnlockBaseAddress(pb, []) }
        guard let y = CVPixelBufferGetBaseAddressOfPlane(pb, 0)?.assumingMemoryBound(to: UInt8.self),
              let uv = CVPixelBufferGetBaseAddressOfPlane(pb, 1)?.assumingMemoryBound(to: UInt8.self) else { return nil }
        let ys = CVPixelBufferGetBytesPerRowOfPlane(pb, 0), uvs = CVPixelBufferGetBytesPerRowOfPlane(pb, 1)
        let sy = Int(i.strideY), su = Int(i.strideU), sv = Int(i.strideV)
        for r in 0..<h { memcpy(y + r * ys, i.dataY + r * sy, w) }
        let cw = Int(i.chromaWidth), ch = Int(i.chromaHeight)
        for r in 0..<ch {
            let d = uv + r * uvs, u = i.dataU + r * su, v = i.dataV + r * sv
            for c in 0..<cw { d[2 * c] = u[c]; d[2 * c + 1] = v[c] }
        }
        return pb
    }
}

// MARK: - floating window outside the app

/// The system picture-in-picture window for video calls (like FaceTime): starts by itself when the user leaves the app
/// during a connected video call and shows the partner's live video.
final class HKCallPip: NSObject, AVPictureInPictureControllerDelegate {
    weak var host: UIView?
    private var ctl: AVPictureInPictureController?
    private var src: UIView?
    private var vc: AVPictureInPictureVideoCallViewController?
    private let view = HKVideoView()
    private var activeObs: NSObjectProtocol?
    var status: String { ctl.map { "possible=\($0.isPictureInPicturePossible) active=\($0.isPictureInPictureActive)" } ?? "off" }

    func enable(_ hub: HKFrameHub) {
        view.attach(hub)
        guard ctl == nil, let host = host else { return }
        guard AVPictureInPictureController.isPictureInPictureSupported() else { CallPip.log("HKRTC pip not supported"); return }
        // the window grows out of / shrinks back into the whole screen
        let s = UIView(frame: host.bounds)
        s.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        s.isUserInteractionEnabled = false
        host.insertSubview(s, at: 0)
        let v = AVPictureInPictureVideoCallViewController()
        v.preferredContentSize = CGSize(width: 9, height: 16)
        view.frame = v.view.bounds
        view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.keepsRunning = true
        view.onSize = { [weak v] sz in if sz.width > 0 && sz.height > 0 { v?.preferredContentSize = sz } }
        v.view.addSubview(view)
        let c = AVPictureInPictureController(contentSource: .init(activeVideoCallSourceView: s, contentViewController: v))
        c.canStartPictureInPictureAutomaticallyFromInline = true
        c.delegate = self
        ctl = c; src = s; vc = v
        activeObs = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            guard let c = self?.ctl, c.isPictureInPictureActive else { return }
            c.stopPictureInPicture()
        }
        CallPip.log("HKRTC pip ready possible=\(c.isPictureInPicturePossible)")
    }

    /// Open the floating window now (the app just went to the background without iOS opening it).
    func startIfNeeded() {
        guard let c = ctl, !c.isPictureInPictureActive else { return }
        CallPip.log("HKRTC pip start by app possible=\(c.isPictureInPicturePossible)")
        if c.isPictureInPicturePossible { c.startPictureInPicture() }
    }

    func disable() {
        if let o = activeObs { NotificationCenter.default.removeObserver(o); activeObs = nil }
        if let c = ctl { CallPip.log("HKRTC pip off"); c.stopPictureInPicture(); c.delegate = nil; c.contentSource = nil }
        ctl = nil; vc = nil
        view.attach(nil)
        view.removeFromSuperview()
        src?.removeFromSuperview(); src = nil
    }

    func pictureInPictureControllerDidStartPictureInPicture(_ c: AVPictureInPictureController) { CallPip.log("HKRTC pip started") }
    func pictureInPictureControllerDidStopPictureInPicture(_ c: AVPictureInPictureController) { CallPip.log("HKRTC pip stopped") }
    func pictureInPictureController(_ c: AVPictureInPictureController, failedToStartPictureInPictureWithError error: Error) {
        CallPip.log("HKRTC pip failed \(error)")
    }
    func pictureInPictureController(_ c: AVPictureInPictureController, restoreUserInterfaceForPictureInPictureStopWithCompletionHandler completionHandler: @escaping (Bool) -> Void) {
        completionHandler(true)
    }
}

// MARK: - video filters

/// The call filters (same looks as the web version's canvas filters), made with Core Image on the camera frames
/// before they are sent. Off in the background (no GPU work allowed there): the raw camera goes out then.
final class HKFx: NSObject, RTCVideoCapturerDelegate {
    var source: RTCVideoSource?
    private let lock = NSLock()
    private var id = ""
    private var t0 = CACurrentMediaTime()
    private var lastT = CACurrentMediaTime()
    private lazy var ctx = CIContext(options: [.cacheIntermediates: false])
    private var pool: CVPixelBufferPool?
    private var poolDims = (0, 0)
    private struct Heart { var x: CGFloat; var y: CGFloat; var s: CGFloat; var vy: CGFloat; var ph: CGFloat; var c: Int }
    private struct Star { var x: CGFloat; var y: CGFloat; var r: CGFloat; var sp: CGFloat; var ph: CGFloat }
    private var hearts: [Heart] = []
    private var stars: [Star] = []
    private var starsW: CGFloat = 0
    private lazy var heartImgs: [CIImage] = ["#ff4d79", "#ff8fab", "#e0336a", "#ff6f91", "#ffffff"].map { Self.shape(heart: true, color: Self.color($0)) }
    private lazy var starImg: CIImage = Self.shape(heart: false, color: .white)

    func setEffect(_ e: String) {
        lock.lock(); id = e; hearts = []; t0 = CACurrentMediaTime(); lock.unlock()
    }

    func capturer(_ c: RTCVideoCapturer, didCapture frame: RTCVideoFrame) {
        guard let src = source else { return }
        lock.lock(); let e = id; lock.unlock()
        guard !e.isEmpty, HKCall.appActive, let cv = frame.buffer as? RTCCVPixelBuffer,
              let out = render(cv.pixelBuffer, rot: frame.rotation, fx: e) else {
            src.capturer(c, didCapture: frame); return
        }
        src.capturer(c, didCapture: RTCVideoFrame(buffer: RTCCVPixelBuffer(pixelBuffer: out), rotation: ._0, timeStampNs: frame.timeStampNs))
    }

    private func render(_ pb: CVPixelBuffer, rot: RTCVideoRotation, fx: String) -> CVPixelBuffer? {
        var img = CIImage(cvPixelBuffer: pb)
        switch rot {
        case ._90: img = img.oriented(.right)
        case ._180: img = img.oriented(.down)
        case ._270: img = img.oriented(.left)
        default: break
        }
        img = img.transformed(by: CGAffineTransform(translationX: -img.extent.minX, y: -img.extent.minY))
        let k = min(1, 720 / max(img.extent.width, img.extent.height))
        if k < 1 { img = img.transformed(by: CGAffineTransform(scaleX: k, y: k)) }
        let w = Int(img.extent.width) & ~1, h = Int(img.extent.height) & ~1
        guard w > 0, h > 0, let out = buffer(w, h) else { return nil }
        let r = CGRect(x: 0, y: 0, width: w, height: h)
        let fin = effect(img.cropped(to: r), fx, CGFloat(w), CGFloat(h)).cropped(to: r)
        ctx.render(fin, to: out, bounds: r, colorSpace: CGColorSpaceCreateDeviceRGB())
        return out
    }

    private func buffer(_ w: Int, _ h: Int) -> CVPixelBuffer? {
        if pool == nil || poolDims != (w, h) {
            let attrs: [String: Any] = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
                                        kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h,
                                        kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any]()]
            var p: CVPixelBufferPool?
            CVPixelBufferPoolCreate(nil, nil, attrs as CFDictionary, &p)
            pool = p; poolDims = (w, h)
        }
        guard let p = pool else { return nil }
        var out: CVPixelBuffer?
        CVPixelBufferPoolCreatePixelBuffer(nil, p, &out)
        return out
    }

    // canvas coordinates (y down, like the web version) -> Core Image (y up)
    private func effect(_ src: CIImage, _ id: String, _ w: CGFloat, _ h: CGFloat) -> CIImage {
        let t = CGFloat(CACurrentMediaTime() - t0), u = w / 400
        let now = CACurrentMediaTime(), dt = CGFloat(min(0.1, max(0.01, now - lastT)))
        lastT = now
        let ext = CGRect(x: 0, y: 0, width: w, height: h)
        func cc(_ i: CIImage, sat: CGFloat, con: CGFloat, bri: CGFloat) -> CIImage {
            i.applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: sat, kCIInputContrastKey: con, kCIInputBrightnessKey: bri])
        }
        func alpha(_ i: CIImage, _ a: CGFloat) -> CIImage {
            i.applyingFilter("CIColorMatrix", parameters: ["inputAVector": CIVector(x: 0, y: 0, z: 0, w: a)])
        }
        func blend(_ mode: String, _ top: CIImage, _ bottom: CIImage) -> CIImage {
            top.applyingFilter(mode, parameters: [kCIInputBackgroundImageKey: bottom]).cropped(to: ext)
        }
        func lin(_ i: CIImage, _ mode: String, _ a: CGFloat, _ c1: String, _ c2: String) -> CIImage {
            let g = CIFilter(name: "CILinearGradient", parameters: ["inputPoint0": CIVector(x: 0, y: h), "inputPoint1": CIVector(x: 0, y: 0),
                                                                     "inputColor0": CIColor(color: Self.color(c1).withAlphaComponent(a)),
                                                                     "inputColor1": CIColor(color: Self.color(c2).withAlphaComponent(a))])!.outputImage!.cropped(to: ext)
            return blend(mode, g, i)
        }
        func rad(_ i: CIImage, _ mode: String, _ a: CGFloat, _ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ col: UIColor) -> CIImage {
            let g = CIFilter(name: "CIRadialGradient", parameters: ["inputCenter": CIVector(x: x, y: h - y), "inputRadius0": 0, "inputRadius1": r,
                                                                     "inputColor0": CIColor(color: col.withAlphaComponent(a)),
                                                                     "inputColor1": CIColor(red: 0, green: 0, blue: 0, alpha: 0)])!.outputImage!.cropped(to: ext)
            return blend(mode, g, i)
        }
        func vig(_ i: CIImage, _ a: CGFloat) -> CIImage {
            i.applyingFilter("CIVignetteEffect", parameters: [kCIInputCenterKey: CIVector(x: w / 2, y: h / 2), kCIInputRadiusKey: hypot(w, h) / 2,
                                                              kCIInputIntensityKey: a, "inputFalloff": 0.6]).cropped(to: ext)
        }
        func grain(_ i: CIImage, _ a: CGFloat) -> CIImage {
            let n = CIFilter(name: "CIRandomGenerator")!.outputImage!
                .transformed(by: CGAffineTransform(translationX: CGFloat(Int.random(in: 0..<128)), y: CGFloat(Int.random(in: 0..<128))))
                .applyingFilter("CIColorControls", parameters: [kCIInputSaturationKey: 0]).cropped(to: ext)
            return blend("CIOverlayBlendMode", alpha(n, a), i)
        }
        func glow(_ i: CIImage, _ mode: String, _ a: CGFloat) -> CIImage {
            let b = i.clampedToExtent().applyingGaussianBlur(sigma: Double(max(4, w / 60))).cropped(to: ext)
            return blend(mode, alpha(b, a), i)
        }
        var i = src
        switch id {
        case "film":
            i = cc(i, sat: 0.8, con: 1.08, bri: 0.02).applyingFilter("CISepiaTone", parameters: [kCIInputIntensityKey: 0.22])
            i = rad(i, "CIScreenBlendMode", 0.5, w * (0.05 + 0.05 * sin(t * 0.5)), h * 0.18, w * 0.75, UIColor(red: 1, green: 0.47, blue: 0.16, alpha: 1))
            i = grain(i, 0.22); i = vig(i, 0.45)
        case "gold":
            i = cc(i, sat: 1.25, con: 1.06, bri: 0.02)
            i = lin(i, "CISoftLightBlendMode", 0.6, "#ffb347", "#ff5e62")
            i = rad(i, "CIScreenBlendMode", 0.4, w * 0.85, h * 0.08, w * 0.9, UIColor(red: 1, green: 0.78, blue: 0.47, alpha: 1))
            i = vig(i, 0.25)
        case "bw":
            i = cc(i, sat: 0, con: 1.28, bri: 0.02); i = grain(i, 0.16); i = vig(i, 0.55)
        case "dream":
            i = cc(i, sat: 1.08, con: 0.94, bri: 0.04)
            i = glow(i, "CIScreenBlendMode", 0.5)
            i = lin(i, "CISoftLightBlendMode", 0.55, "#ffb6dc", "#a99bff")
            i = rad(i, "CIScreenBlendMode", 0.25, w * 0.5, h * 0.1, w * 0.8, UIColor(red: 1, green: 0.9, blue: 0.98, alpha: 1))
        case "vhs":
            i = cc(i, sat: 1.4, con: 1.12, bri: 0)
            i = blend("CIScreenBlendMode", alpha(i.transformed(by: CGAffineTransform(translationX: 5 * u, y: 0)), 0.28), i)
            i = lin(i, "CISoftLightBlendMode", 0.35, "#ff2bd6", "#25e2ff")
            let lines = CIFilter(name: "CIStripesGenerator", parameters: ["inputColor0": CIColor(red: 0, green: 0, blue: 0, alpha: 0.2),
                                                                           "inputColor1": CIColor(red: 0, green: 0, blue: 0, alpha: 0),
                                                                           "inputWidth": 1.5])!.outputImage!
                .transformed(by: CGAffineTransform(rotationAngle: .pi / 2)).cropped(to: ext)
            i = lines.composited(over: i)
            let by = ((t * 0.35).truncatingRemainder(dividingBy: 1.2) - 0.1) * h
            let band = CIImage(color: CIColor(red: 1, green: 1, blue: 1, alpha: 0.12)).cropped(to: CGRect(x: 0, y: h - by - 18 * u, width: w, height: 18 * u))
            i = blend("CIScreenBlendMode", band, i)
            i = grain(i, 0.12); i = vig(i, 0.3)
        case "soft":
            i = cc(i, sat: 1.06, con: 0.92, bri: 0.035)
            i = glow(i, "CISourceOverCompositing", 0.38)
            i = glow(i, "CIScreenBlendMode", 0.18)
            i = lin(i, "CISoftLightBlendMode", 0.3, "#ffe0cc", "#ffc2b3")
        case "hearts":
            i = cc(i, sat: 1.1, con: 1, bri: 0.02)
            i = rad(i, "CIScreenBlendMode", 0.2, w * 0.5, h, h * 0.6, UIColor(red: 1, green: 0.31, blue: 0.51, alpha: 1))
            if Double.random(in: 0..<1) < 0.2 {
                let edge = Double.random(in: 0..<1) < 0.75
                let x: CGFloat = edge ? (Bool.random() ? CGFloat.random(in: 0..<0.28) : 0.72 + CGFloat.random(in: 0..<0.28)) * w : CGFloat.random(in: 0..<w)
                hearts.append(Heart(x: x, y: h + 20 * u, s: (14 + CGFloat.random(in: 0..<20)) * u, vy: (40 + CGFloat.random(in: 0..<50)) * u,
                                    ph: CGFloat.random(in: 0..<6), c: Int.random(in: 0..<5)))
            }
            var keep: [Heart] = []
            for var p in hearts {
                p.y -= p.vy * dt * 1.2
                let a = max(0, min(1, p.y / (h * 0.35)))
                if p.y < -p.s || a <= 0 { continue }
                keep.append(p)
                let img = heartImgs[p.c], sc = p.s / img.extent.width
                let x = p.x + sin(t * 2 + p.ph) * 10 * u - p.s / 2
                i = alpha(img.transformed(by: CGAffineTransform(scaleX: sc, y: sc).concatenating(CGAffineTransform(translationX: x, y: h - p.y - p.s))), a * 0.9).composited(over: i)
            }
            hearts = keep
        case "spark":
            i = cc(i, sat: 1.12, con: 1, bri: 0.025)
            i = glow(i, "CIScreenBlendMode", 0.28)
            if starsW != w {
                starsW = w
                stars = (0..<18).map { _ in
                    let edge = Double.random(in: 0..<1) < 0.7
                    let x: CGFloat = edge ? (Bool.random() ? CGFloat.random(in: 0..<0.22) : 0.78 + CGFloat.random(in: 0..<0.22)) * w : CGFloat.random(in: 0..<w)
                    return Star(x: x, y: CGFloat.random(in: 0..<h), r: (7 + CGFloat.random(in: 0..<11)) * u, sp: 1.5 + CGFloat.random(in: 0..<2.5), ph: CGFloat.random(in: 0..<6))
                }
            }
            for s in stars {
                let k2 = max(0, sin(t * s.sp + s.ph))
                if k2 < 0.05 { continue }
                for (mul, a) in [(CGFloat(1), k2), (2.2, k2 * 0.35)] {
                    let r = s.r * k2 * mul, sc = 2 * r / starImg.extent.width
                    i = alpha(starImg.transformed(by: CGAffineTransform(scaleX: sc, y: sc).concatenating(CGAffineTransform(translationX: s.x - r, y: h - s.y - r))), a).composited(over: i)
                }
            }
            i = lin(i, "CISoftLightBlendMode", 0.25, "#fff6c8", "#e2c8ff")
        default: break
        }
        return i
    }

    private static func color(_ hex: String) -> UIColor {
        var v: UInt64 = 0
        Scanner(string: hex.replacingOccurrences(of: "#", with: "")).scanHexInt64(&v)
        return UIColor(red: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }

    /// the web version's heart / 4-point star shapes, drawn once at 64 px
    private static func shape(heart: Bool, color: UIColor) -> CIImage {
        let s: CGFloat = 64
        let img = UIGraphicsImageRenderer(size: CGSize(width: s, height: s)).image { c in
            let p = UIBezierPath()
            if heart {
                let x = s / 2, y: CGFloat = 0
                p.move(to: CGPoint(x: x, y: y + s * 0.3))
                p.addCurve(to: CGPoint(x: x - s * 0.5, y: y + s * 0.3), controlPoint1: CGPoint(x: x, y: y), controlPoint2: CGPoint(x: x - s * 0.5, y: y))
                p.addCurve(to: CGPoint(x: x, y: y + s), controlPoint1: CGPoint(x: x - s * 0.5, y: y + s * 0.6), controlPoint2: CGPoint(x: x, y: y + s * 0.78))
                p.addCurve(to: CGPoint(x: x + s * 0.5, y: y + s * 0.3), controlPoint1: CGPoint(x: x, y: y + s * 0.78), controlPoint2: CGPoint(x: x + s * 0.5, y: y + s * 0.6))
                p.addCurve(to: CGPoint(x: x, y: y + s * 0.3), controlPoint1: CGPoint(x: x + s * 0.5, y: y), controlPoint2: CGPoint(x: x, y: y))
            } else {
                let x = s / 2, y = s / 2, r = s / 2
                p.move(to: CGPoint(x: x, y: y - r))
                p.addQuadCurve(to: CGPoint(x: x + r, y: y), controlPoint: CGPoint(x: x, y: y))
                p.addQuadCurve(to: CGPoint(x: x, y: y + r), controlPoint: CGPoint(x: x, y: y))
                p.addQuadCurve(to: CGPoint(x: x - r, y: y), controlPoint: CGPoint(x: x, y: y))
                p.addQuadCurve(to: CGPoint(x: x, y: y - r), controlPoint: CGPoint(x: x, y: y))
            }
            color.setFill()
            p.fill()
        }
        return CIImage(image: img) ?? CIImage(color: .clear).cropped(to: CGRect(x: 0, y: 0, width: s, height: s))
    }
}

#if targetEnvironment(simulator)
/// Simulator only (no camera there): a moving test picture as the "camera", for testing calls on the Mac.
final class HKPattern {
    private var timer: Timer?
    private let cap: RTCVideoCapturer
    private weak var sink: HKFx?
    private var n = 0
    init(_ fx: HKFx) {
        sink = fx
        cap = RTCVideoCapturer(delegate: fx)
        timer = Timer.scheduledTimer(withTimeInterval: 1.0 / 15, repeats: true) { [weak self] _ in self?.frame() }
    }
    func stop() { timer?.invalidate(); timer = nil }
    private func frame() {
        n += 1
        let w = 360, h = 640
        var pb: CVPixelBuffer?
        CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_32BGRA, [kCVPixelBufferIOSurfacePropertiesKey: [:] as [String: Any]] as CFDictionary, &pb)
        guard let b = pb else { return }
        CVPixelBufferLockBaseAddress(b, [])
        if let base = CVPixelBufferGetBaseAddress(b)?.assumingMemoryBound(to: UInt8.self) {
            let rb = CVPixelBufferGetBytesPerRow(b), bar = (n * 6) % h
            for y in 0..<h {
                let row = base + y * rb
                for x in 0..<w {
                    let o = x * 4, onBar = abs(y - bar) < 24
                    row[o] = onBar ? 255 : UInt8((x * 255) / w)
                    row[o + 1] = onBar ? 255 : UInt8((y * 255) / h)
                    row[o + 2] = onBar ? 255 : UInt8((n * 3) % 255)
                    row[o + 3] = 255
                }
            }
        }
        CVPixelBufferUnlockBaseAddress(b, [])
        sink?.capturer(cap, didCapture: RTCVideoFrame(buffer: RTCCVPixelBuffer(pixelBuffer: b), rotation: ._0, timeStampNs: Int64(CACurrentMediaTime() * 1e9)))
    }
}
#endif

// MARK: - calls answered on the system call screen (HKCallKit)

extension HKCall {
    /// Answers the partner's offer without the page (it may be asleep or not loaded): open the microphone (and camera),
    /// take the offer, make the answer. The page takes the running call over later ("adopt", then op "sync").
    func answerIncoming(offer: [String: Any], video: Bool, ice: [[String: Any]], done: @escaping (_ sdp: String?, _ cam: Bool, _ err: String?) -> Void) {
        open(["video": video, "face": "user", "ice": ice]) { [weak self] r in
            guard let self = self else { return }
            if let e = r["err"] as? String { done(nil, false, "open " + e); return }
            let cam = r["cam"] as? Bool ?? false
            self.remote(["type": offer["type"] as? String ?? "offer", "sdp": offer["sdp"] as? String ?? ""]) { r2 in
                if let e = r2["err"] as? String { done(nil, cam, "remote " + e); return }
                self.answer { r3 in
                    if let e = r3["err"] as? String { done(nil, cam, "answer " + e); return }
                    done(r3["sdp"] as? String, cam, nil)
                }
            }
        }
    }

    /// the page took the call over: tell it what it missed (partner video, connection state)
    func resync() {
        guard active else { return }
        CallPip.log("HKRTC resync state=\(state) rv=\(remoteVideo != nil)")
        // answered while there was no page: the floating video window could not be prepared then
        if let wv = webView { ensureContainers(wv) }
        if state == "connected", video, remoteVideo != nil, partnerPic { pip.enable(rHub) }
        if remoteVideo != nil { event(["t": "rv"]) }
        event(["t": "state", "s": state])
    }

    /// mute from the system call screen
    func setMuted(_ on: Bool) { aTrack?.isEnabled = !on }

    /// CallKit could not take the call after all (its answer failed): run the audio the normal way
    func audioWithoutCallKit() {
        guard active, ckAudio else { return }
        ckAudio = false
        CallPip.log("HKRTC audio without callkit")
        #if !targetEnvironment(simulator)
        RTCAudioSession.sharedInstance().useManualAudio = false
        q.async {
            let s = RTCAudioSession.sharedInstance()
            s.lockForConfiguration()
            try? s.setActive(true)
            s.unlockForConfiguration()
        }
        #endif
    }
}
