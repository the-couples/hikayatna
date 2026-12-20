import UserNotifications
import CryptoKit
import Security

/// End-to-end encrypted chat (e2e.js): a chat notification arrives with only "new message" readable; the real sender line
/// and text travel encrypted in "enc" ('hke1:<key id>:<iv>:<ciphertext+tag>', AES-GCM, additional data "n").
/// This extension opens it with the couple's chat key, which the app keeps in the Keychain shared through the App Group
/// (HKE2E.swift), and shows the real text. Without the key (or on any error) the "new message" text stays.
final class NotificationService: UNNotificationServiceExtension {
    private var done: ((UNNotificationContent) -> Void)?
    private var content: UNMutableNotificationContent?

    override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        done = contentHandler
        let c = (request.content.mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
        content = c
        if let e = request.content.userInfo["enc"] as? String, let s = Self.open(e, aad: "n"),
           let j = (try? JSONSerialization.jsonObject(with: Data(s.utf8))) as? [String: Any] {
            if let t = j["t"] as? String, !t.isEmpty { c.title = t }
            if let b = j["b"] as? String, !b.isEmpty { c.body = b }
        }
        contentHandler(c)
        done = nil
    }

    override func serviceExtensionTimeWillExpire() {
        if let d = done, let c = content { d(c) }
        done = nil
    }

    static func open(_ s: String, aad: String) -> String? {
        let p = s.split(separator: ":", omittingEmptySubsequences: false).map(String.init)
        guard p.count == 4, p[0] == "hke1", let key = key(p[1]),
              let iv = Data(base64Encoded: p[2]), let ct = Data(base64Encoded: p[3]), ct.count > 16,
              let nonce = try? AES.GCM.Nonce(data: iv),
              let box = try? AES.GCM.SealedBox(nonce: nonce, ciphertext: ct.prefix(ct.count - 16), tag: ct.suffix(16)),
              let plain = try? AES.GCM.open(box, using: key, authenticating: Data(aad.utf8)) else { return nil }
        return String(data: plain, encoding: .utf8)
    }

    /// the same Keychain items the app writes (service "hk-e2e", account = key id)
    private static func key(_ kid: String) -> SymmetricKey? {
        guard !kid.isEmpty, kid.count <= 24, kid.allSatisfy({ $0.isLetter || $0.isNumber }) else { return nil }
        for grp in [true, false] {
            var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "hk-e2e",
                                    kSecAttrAccount as String: kid, kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
            if grp { q[kSecAttrAccessGroup as String] = "group.com.hikayatna.app" }
            var r: CFTypeRef?
            guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data,
                  let j = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any],
                  let raw = (j["raw"] as? String).flatMap({ Data(base64Encoded: $0) }), raw.count == 32 else { continue }
            return SymmetricKey(data: raw)
        }
        return nil
    }
}
