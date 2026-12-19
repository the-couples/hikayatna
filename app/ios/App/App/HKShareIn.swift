import UIKit
import WebKit

/// Photos/videos shared to حكايتنا from another app's share sheet. The HKShare extension leaves them in the App Group
/// folder (<group>/share/<ms>-<uuid>/ with manifest.json written last) and opens hikayatna://share. Here they are moved
/// into the app's tmp folder (Capacitor serves any file of the app to the page) and handed to the page:
/// window.__hkShareIn({to:"chat"|"album", files:[{path,name,mime}]}) returns true once it took them, false while
/// nobody is signed in yet (then it is tried again for a few minutes).
/// Message "hkshare" {op:"lang", lang}: the page tells which language it is in, so the share sheet uses the same one.
final class HKShareIn: NSObject, WKScriptMessageHandlerWithReply {
    static let shared = HKShareIn()
    static let group = "group.com.hikayatna.app"

    weak var webView: WKWebView?
    private var queue: [[String: Any]] = []
    private var tries = 0
    private var retryWork: DispatchWorkItem?

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        let b = message.body as? [String: Any] ?? [:]
        if (b["op"] as? String) == "lang", let l = b["lang"] as? String, ["ar", "en", "tr"].contains(l),
           let box = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.group) {
            try? l.write(to: box.appendingPathComponent("lang"), atomically: true, encoding: .utf8)
        }
        replyHandler(["ok": true], nil)
    }

    /// Takes every finished share out of the shared folder (called whenever the app comes to the screen).
    func check() {
        let fm = FileManager.default
        guard let box = fm.containerURL(forSecurityApplicationGroupIdentifier: Self.group) else { return }
        let inbox = box.appendingPathComponent("share", isDirectory: true)
        let out = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("shared", isDirectory: true)
        let now = Date().timeIntervalSince1970 * 1000
        func stamp(_ u: URL) -> Double { Double(u.lastPathComponent.split(separator: "-").first ?? "") ?? 0 }
        // the ones the page already took
        for d in (try? fm.contentsOfDirectory(at: out, includingPropertiesForKeys: nil)) ?? [] where now - stamp(d) > 86_400_000 {
            try? fm.removeItem(at: d)
        }
        let dirs = ((try? fm.contentsOfDirectory(at: inbox, includingPropertiesForKeys: nil)) ?? []).sorted { $0.lastPathComponent < $1.lastPathComponent }
        guard !dirs.isEmpty else { return }
        try? fm.createDirectory(at: out, withIntermediateDirectories: true)
        for d in dirs {
            let age = now - stamp(d)
            guard let data = try? Data(contentsOf: d.appendingPathComponent("manifest.json")),
                  let m = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let files = m["files"] as? [[String: Any]] else {
                if age > 600_000 { try? fm.removeItem(at: d) }   // never finished
                continue
            }
            // shared many hours ago and never opened: don't send it out of the blue now
            if age > 6 * 3_600_000 { try? fm.removeItem(at: d); continue }
            let dest = out.appendingPathComponent(d.lastPathComponent, isDirectory: true)
            try? fm.removeItem(at: dest)
            do { try fm.moveItem(at: d, to: dest) } catch { NSLog("HKSHARE move %@", "\(error)"); try? fm.removeItem(at: d); continue }
            let list: [[String: Any]] = files.compactMap { f in
                guard let n = f["name"] as? String else { return nil }
                return ["path": dest.appendingPathComponent(n).path, "name": n, "mime": f["mime"] as? String ?? ""]
            }
            if !list.isEmpty { queue.append(["to": (m["to"] as? String) == "album" ? "album" : "chat", "files": list]) }
        }
        NSLog("HKSHARE in: %d waiting", queue.count)
        tries = 0
        deliver()
    }

    private func deliver() {
        retryWork?.cancel()
        guard let p = queue.first else { return }
        guard let wv = webView, let data = try? JSONSerialization.data(withJSONObject: p), let json = String(data: data, encoding: .utf8) else { retry(); return }
        wv.evaluateJavaScript("window.__hkShareIn?window.__hkShareIn(\(json)):false") { r, _ in
            if (r as? Bool) == true {
                NSLog("HKSHARE handed to the page")
                if !self.queue.isEmpty { self.queue.removeFirst() }
                self.tries = 0
                self.deliver()
            } else { self.retry() }
        }
    }

    private func retry() {
        tries += 1
        guard tries < 120 else { queue.removeAll(); return }   // ~3 minutes and still nobody signed in
        let w = DispatchWorkItem { [weak self] in self?.deliver() }
        retryWork = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5, execute: w)
    }
}
