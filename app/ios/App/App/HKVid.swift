import UIKit
import WebKit
import PhotosUI
import UniformTypeIdentifiers

/// Videos for the chat (Hassan, 2026-12-24: "choosing a video takes long, sending it takes long").
/// The page's own file button made iOS convert the whole video before the picker even closed, and then the page
/// compressed it a second time. Here the picker hands over the original at once (preferredAssetRepresentationMode
/// .current: no conversion), it closes immediately, and the video chip makes the small copy (HKShrink) while the
/// chat already shows the video with its ring.
///
/// Message "hkvid" (with reply):
///   {op:"pick", max}   -> the system photo picker, videos only. Reply {n, sid} when it closes (n = 0: cancelled)
///   {op:"file", path}  -> the same for a video already in the app's folder (share sheet). Reply {n:1, sid}
///   {op:"stop", sid}   -> forget that batch       {op:"drop", path} -> the page has read the file: delete it
/// Events to the page, per video i of the batch: window.__hkVid(sid, i, e), e.st =
///   "load" {p}   being fetched (iCloud)            "meta" {img,dur,w,h}   first picture and length
///   "comp" {p}   being made smaller                "done" {path,mime,size} ready to send      "err" {err: long|size|read}
/// Every step is written to Documents/hkpip.log ("HKVID ...").
final class HKVid: NSObject, WKScriptMessageHandlerWithReply, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
    static let shared = HKVid()
    weak var webView: WKWebView?
    weak var host: UIViewController?

    private var reply: ((Any?, String?) -> Void)?
    private var nextSid = 1
    private var stopped = Set<Int>()                 // main thread and `lock`
    private let lock = NSLock()
    private let work = DispatchQueue(label: "hk.vid", qos: .userInitiated)
    private var ready: [Int: [Int: URL]] = [:]       // `lock`
    private var watch: [NSKeyValueObservation] = []
    private var bg = UIBackgroundTaskIdentifier.invalid, busy = 0

    private var dir: URL {
        let u = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("hkvid", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }

    override init() {
        super.init()
        // copies left behind when the app was closed in the middle of sending
        let u = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("hkvid", isDirectory: true)
        try? FileManager.default.removeItem(at: u)
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let b = message.body as? [String: Any], let op = b["op"] as? String else { replyHandler(nil, "bad"); return }
        switch op {
        case "pick":
            guard reply == nil, let host = host, host.presentedViewController == nil else { replyHandler(["n": 0, "busy": true], nil); return }
            var c = PHPickerConfiguration()
            c.filter = .videos
            c.selectionLimit = max(1, min(10, b["max"] as? Int ?? 10))
            c.preferredAssetRepresentationMode = .current
            c.selection = .ordered
            let p = PHPickerViewController(configuration: c)
            p.delegate = self
            reply = replyHandler
            host.present(p, animated: true) { p.presentationController?.delegate = self }
        case "file":
            guard let path = b["path"] as? String, FileManager.default.isReadableFile(atPath: path) else { replyHandler(["n": 0], nil); return }
            let sid = newSid()
            replyHandler(["n": 1, "sid": sid], nil)
            begin()
            work.async { self.process(URL(fileURLWithPath: path), sid, 0); self.end() }
        case "stop":
            if let s = b["sid"] as? Int { lock.lock(); stopped.insert(s); lock.unlock() }
            replyHandler(["ok": true], nil)
        case "drop":
            // only our own copies
            if let p = b["path"] as? String {
                let u = URL(fileURLWithPath: p).standardizedFileURL
                if u.path.hasPrefix(dir.standardizedFileURL.path + "/") { try? FileManager.default.removeItem(at: u) }
            }
            replyHandler(["ok": true], nil)
        case "log":
            CallPip.log("HKVID page " + String((b["m"] as? String ?? "").prefix(200)))
            replyHandler(["ok": true], nil)
        default: replyHandler(nil, "op")
        }
    }

    private func newSid() -> Int { let s = nextSid; nextSid += 1; return s }
    private func isStopped(_ s: Int) -> Bool { lock.lock(); defer { lock.unlock() }; return stopped.contains(s) }

    /// A few more seconds of work if the user leaves the app in the middle
    private func begin() {
        busy += 1
        guard bg == .invalid else { return }
        bg = UIApplication.shared.beginBackgroundTask(withName: "hk.vid") { [weak self] in self?.endBg() }
    }
    private func end() { DispatchQueue.main.async { self.busy -= 1; if self.busy <= 0 { self.busy = 0; self.endBg() } } }
    private func endBg() { if bg != .invalid { UIApplication.shared.endBackgroundTask(bg); bg = .invalid } }

    // MARK: picker

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {   // swiped away
        reply?(["n": 0], nil); reply = nil
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let r = reply else { return }
        reply = nil
        guard !results.isEmpty else { r(["n": 0], nil); return }
        let sid = newSid(), t0 = Date()
        CallPip.log("HKVID pick \(results.count)")
        r(["n": results.count, "sid": sid], nil)
        for (i, x) in results.enumerated() {
            begin()
            let ip = x.itemProvider
            let type = ip.registeredTypeIdentifiers.first { UTType($0)?.conforms(to: .movie) == true } ?? UTType.movie.identifier
            let prog = ip.loadFileRepresentation(forTypeIdentifier: type) { url, err in
                // the file is only ours until this block returns: take it (same disk, so this is instant)
                var mine: URL?
                if let url = url {
                    let to = self.dir.appendingPathComponent(UUID().uuidString + "." + (url.pathExtension.isEmpty ? "mov" : url.pathExtension.lowercased()))
                    do { try FileManager.default.moveItem(at: url, to: to); mine = to } catch { do { try FileManager.default.copyItem(at: url, to: to); mine = to } catch { CallPip.log("HKVID take \(error)") } }
                }
                CallPip.log(String(format: "HKVID got %d %.2fs %@", i, Date().timeIntervalSince(t0), mine == nil ? "FAILED \(String(describing: err))" : type))
                guard let u = mine else { self.tell(sid, i, ["st": "err", "err": "read"]); self.end(); return }
                self.lock.lock(); self.ready[sid, default: [:]][i] = u; self.lock.unlock()
                self.work.async {
                    // chosen together, they arrive in any order within a moment: the first one chosen goes first
                    if results.count > 1, i > 0 { Thread.sleep(forTimeInterval: 0.12) }
                    self.lock.lock()
                    let k = self.ready[sid]?.keys.min(), f = k.flatMap { self.ready[sid]?.removeValue(forKey: $0) }
                    if self.ready[sid]?.isEmpty == true { self.ready[sid] = nil }
                    self.lock.unlock()
                    if let k = k, let f = f { self.process(f, sid, k) }
                    self.end()
                }
            }
            // a video that is only in iCloud comes down first: show how far
            DispatchQueue.main.async {
                self.watch.removeAll { _ in self.busy <= 1 }
                self.watch.append(prog.observe(\.fractionCompleted) { p, _ in self.tell(sid, i, ["st": "load", "p": p.fractionCompleted]) })
            }
        }
    }

    // MARK: one video

    private func process(_ src: URL, _ sid: Int, _ i: Int) {
        let t0 = Date(), ours = src.path.contains("/hkvid/")
        func bye() { if ours { try? FileManager.default.removeItem(at: src) } }
        guard !isStopped(sid) else { bye(); return }
        guard let m = HKShrink.info(src), m.w > 0 else { tell(sid, i, ["st": "err", "err": "read"]); bye(); return }
        guard m.dur <= HKShrink.maxDur else { tell(sid, i, ["st": "err", "err": "long"]); bye(); return }
        var e: [String: Any] = ["st": "meta", "dur": m.dur, "w": m.w, "h": m.h]
        if let j = HKShrink.poster(src) { e["img"] = "data:image/jpeg;base64," + j.base64EncodedString() }
        tell(sid, i, e)
        // small enough and playable everywhere: exactly as it is
        if m.h264, m.size <= HKShrink.maxSend {
            CallPip.log("HKVID \(i) as is \(m.size) B \(Int(m.dur)) s")
            tell(sid, i, ["st": "done", "path": src.path, "size": m.size, "mime": src.pathExtension == "mov" ? "video/quicktime" : "video/mp4", "own": ours])
            return
        }
        let dst = dir.appendingPathComponent(UUID().uuidString + ".mp4")
        var last: Error?
        for round in 0..<2 {   // iOS stops the video chip when the app leaves the screen: once more after that
            if round > 0 { waitActive() }
            do {
                try HKShrink.run(src, to: dst, stop: { self.isStopped(sid) }) { p in self.tell(sid, i, ["st": "comp", "p": p]) }
                last = nil; break
            } catch { last = error; CallPip.log("HKVID shrink \(error)"); if isStopped(sid) { bye(); return } }
        }
        if last != nil {
            // as it is, if it fits
            if m.size <= 25_000_000 { tell(sid, i, ["st": "done", "path": src.path, "size": m.size, "mime": src.pathExtension == "mov" ? "video/quicktime" : "video/mp4", "own": ours]) }
            else { tell(sid, i, ["st": "err", "err": "size"]); bye() }
            return
        }
        bye()
        let size = ((try? FileManager.default.attributesOfItem(atPath: dst.path))?[.size] as? NSNumber)?.int64Value ?? 0
        CallPip.log(String(format: "HKVID %d %dx%d %.0fs %lld -> %lld B in %.1fs", i, m.w, m.h, m.dur, m.size, size, Date().timeIntervalSince(t0)))
        if size == 0 || size > 25_000_000 { try? FileManager.default.removeItem(at: dst); tell(sid, i, ["st": "err", "err": "size"]); return }
        tell(sid, i, ["st": "done", "path": dst.path, "size": size, "mime": "video/mp4", "own": true])
    }

    private func waitActive() {
        for _ in 0..<600 {
            var on = false
            DispatchQueue.main.sync { on = UIApplication.shared.applicationState == .active }
            if on { return }
            Thread.sleep(forTimeInterval: 0.5)
        }
    }

    private func tell(_ sid: Int, _ i: Int, _ e: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: e), let j = String(data: d, encoding: .utf8) else { return }
        DispatchQueue.main.async { self.webView?.evaluateJavaScript("window.__hkVid&&window.__hkVid(\(sid),\(i),\(j))", completionHandler: nil) }
    }
}
