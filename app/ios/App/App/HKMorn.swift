import UIKit
import WebKit
import UserNotifications
import Capacitor

/// Quiet reminders of the couple's morning (src/morning.js): "your sun is waiting" in the morning, "leave something for
/// tomorrow" in the evening. The page plans them for the next days on every opening; they carry no sound, and are only
/// planned when notifications are already allowed (this never asks for the permission).
///
/// Message "hkmorn" (with reply):
///   {op:"plan", items:[{id, ts (ms), title, body, open}]}  -> these replace the reminders planned before
///   {op:"open"}  -> {open}: the screen of the reminder that was tapped while the page was not there yet
final class HKMorn: NSObject, WKScriptMessageHandlerWithReply, NotificationHandlerProtocol {
    static let shared = HKMorn()
    private static let mark = "hkmorn."
    weak var webView: WKWebView?
    private var pending: String?
    private var round = 0

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let b = message.body as? [String: Any], let op = b["op"] as? String else { replyHandler(nil, "bad"); return }
        switch op {
        case "open":
            replyHandler(["open": pending ?? ""], nil)
            pending = nil
        case "plan":
            let items = (b["items"] as? [[String: Any]] ?? []).prefix(12)
            round += 1
            let my = round, nc = UNUserNotificationCenter.current()
            nc.getPendingNotificationRequests { old in
                DispatchQueue.main.async {
                    guard my == self.round else { replyHandler(["ok": false], nil); return }   // a newer plan is on its way
                    nc.removePendingNotificationRequests(withIdentifiers: old.map(\.identifier).filter { $0.hasPrefix(Self.mark) })
                    nc.getNotificationSettings { s in
                        guard s.authorizationStatus == .authorized || s.authorizationStatus == .provisional else {
                            DispatchQueue.main.async { replyHandler(["ok": false, "why": "off"], nil) }
                            return
                        }
                        var n = 0
                        for i in items {
                            guard let id = i["id"] as? String, let ts = (i["ts"] as? NSNumber)?.doubleValue,
                                  let title = i["title"] as? String, let body = i["body"] as? String else { continue }
                            let wait = ts / 1000 - Date().timeIntervalSince1970
                            guard wait > 30, wait < 8 * 86_400 else { continue }
                            let c = UNMutableNotificationContent()
                            c.title = String(title.prefix(80)); c.body = String(body.prefix(160))
                            c.userInfo = ["open": i["open"] as? String ?? "morn"]
                            c.threadIdentifier = "morn"
                            nc.add(UNNotificationRequest(identifier: Self.mark + id, content: c,
                                                         trigger: UNTimeIntervalNotificationTrigger(timeInterval: wait, repeats: false)))
                            n += 1
                        }
                        DispatchQueue.main.async { replyHandler(["ok": true, "n": n], nil) }
                    }
                }
            }
        default: replyHandler(nil, "op")
        }
    }

    // Capacitor hands every notification that did not come from the server to this one
    func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions { [] }   // the app is open: nothing to remind of
    func didReceive(response: UNNotificationResponse) {
        guard response.notification.request.identifier.hasPrefix(Self.mark) else { return }
        let o = response.notification.request.content.userInfo["open"] as? String ?? "morn"
        guard o.range(of: "^[a-z:0-9_-]{1,40}$", options: .regularExpression) != nil else { return }
        DispatchQueue.main.async {
            self.pending = o
            self.webView?.evaluateJavaScript("window.__hkGo?(window.__hkGo('\(o)'),true):false") { r, _ in
                if (r as? Bool) == true { self.pending = nil }
            }
        }
    }
}
