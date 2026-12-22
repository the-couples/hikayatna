import ReplayKit

/// Screen sharing in calls: iOS starts this small program when the user shares the whole screen with "حكايتنا"
/// (the system's own sheet, its own 3-2-1 and red mark). It hands the pictures to the app, which is in the call.
/// Sound is not shared. No call waiting for a screen: it stops at once with a message.
class SampleHandler: RPBroadcastSampleHandler {
    private var sender: HKScreenSender?
    private var done = false

    override func broadcastStarted(withSetupInfo setupInfo: [String: NSObject]?) {
        let fd = HKScreenWire.connect()
        guard fd >= 0 else {
            finishBroadcastWithError(NSError(domain: "hk.screen", code: 1, userInfo: [NSLocalizedFailureReasonErrorKey: Self.text(0), NSLocalizedDescriptionKey: Self.text(0)]))
            return
        }
        let s = HKScreenSender(fd: fd)
        s.onClosed = { [weak self] in DispatchQueue.main.async { self?.finish() } }
        sender = s
    }

    override func broadcastFinished() { done = true; sender?.stop(); sender = nil }

    override func processSampleBuffer(_ sb: CMSampleBuffer, with type: RPSampleBufferType) {
        guard type == .video, let s = sender, CMSampleBufferIsValid(sb), let pb = CMSampleBufferGetImageBuffer(sb) else { return }
        var rot = 0
        if let n = CMGetAttachment(sb, key: RPVideoSampleOrientationKey as CFString, attachmentModeOut: nil) as? NSNumber,
           let o = CGImagePropertyOrientation(rawValue: n.uint32Value) {
            switch o {
            case .left, .leftMirrored: rot = 270
            case .right, .rightMirrored: rot = 90
            case .down, .downMirrored: rot = 180
            default: rot = 0
            }
        }
        s.send(pb, rot: rot, now: CACurrentMediaTime())
    }

    /// the app ended the sharing (its stop button, or the call is over): end quietly, without iOS's error alert
    private func finish() {
        guard !done else { return }
        done = true
        sender = nil
        let sel = #selector(RPBroadcastSampleHandler.finishBroadcastWithError(_:))
        if responds(to: sel) { perform(sel, with: nil) }
    }

    private static func text(_ k: Int) -> String {
        let l = Locale.preferredLanguages.first ?? "ar"
        if l.hasPrefix("en") { return "Open a call in Hikayatna first, then share your screen from there." }
        if l.hasPrefix("tr") { return "Önce Hikayatna'da bir arama başlat, sonra ekranını oradan paylaş." }
        return "افتح مكالمة بتطبيق حكايتنا أولاً، ثم شارك الشاشة من هناك."
    }
}
