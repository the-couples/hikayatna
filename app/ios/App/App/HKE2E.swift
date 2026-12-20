import Foundation
import Security
import WebKit
import CryptoKit

/// Chat keys of the end-to-end encrypted chat (e2e.js), kept in the Keychain and shared with the notification extension
/// (HKNotify) through the App Group, so a notification can show the message text even when the app isn't running.
/// Message "hke2e" (postMessage returns a Promise):
///   {op:"put", kid, raw (base64, 32 bytes), cid} -> {ok}     {op:"all"} -> {keys: {kid: {raw, cid}}}
///   {op:"del", kid} -> {ok}                                  {op:"wipe"} -> {ok}   (signing out)
final class HKE2E: NSObject, WKScriptMessageHandlerWithReply {
    static let shared = HKE2E()
    static let service = "hk-e2e"
    static let group = "group.com.hikayatna.app"

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        let b = message.body as? [String: Any] ?? [:]
        switch b["op"] as? String ?? "" {
        case "put":
            guard let kid = b["kid"] as? String, Self.okKid(kid), let raw = b["raw"] as? String, Data(base64Encoded: raw)?.count == 32 else {
                replyHandler(["ok": false], nil); return
            }
            let v = (try? JSONSerialization.data(withJSONObject: ["raw": raw, "cid": b["cid"] as? String ?? ""])) ?? Data()
            replyHandler(["ok": Self.save(kid, v)], nil)
        case "all":
            var keys: [String: Any] = [:]
            for (kid, d) in Self.all() {
                if let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any] { keys[kid] = j }
            }
            replyHandler(["ok": true, "keys": keys], nil)
        case "del":
            if let kid = b["kid"] as? String { Self.remove(kid) }
            replyHandler(["ok": true], nil)
        case "wipe":
            for (kid, _) in Self.all() { Self.remove(kid) }
            replyHandler(["ok": true], nil)
        default:
            replyHandler(["ok": false], nil)
        }
    }

    static func okKid(_ k: String) -> Bool { !k.isEmpty && k.count <= 24 && k.allSatisfy { $0.isLetter || $0.isNumber } }

    // MARK: Keychain (the App Group is also a Keychain access group; without it, e.g. a simulator build: the app's own)
    private static func base(_ grp: Bool) -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service]
        if grp { q[kSecAttrAccessGroup as String] = group }
        return q
    }
    @discardableResult static func save(_ kid: String, _ v: Data) -> Bool {
        for grp in [true, false] {
            var q = base(grp); q[kSecAttrAccount as String] = kid
            SecItemDelete(q as CFDictionary)
            q[kSecValueData as String] = v
            q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            let st = SecItemAdd(q as CFDictionary, nil)
            if st == errSecSuccess { return true }
            if st != errSecMissingEntitlement { return false }
        }
        return false
    }
    static func all() -> [String: Data] {
        var out: [String: Data] = [:]
        for grp in [false, true] {
            var q = base(grp)
            q[kSecReturnAttributes as String] = true; q[kSecReturnData as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitAll
            var r: CFTypeRef?
            guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let items = r as? [[String: Any]] else { continue }
            for i in items { if let a = i[kSecAttrAccount as String] as? String, let d = i[kSecValueData as String] as? Data { out[a] = d } }
        }
        return out
    }
    static func remove(_ kid: String) {
        for grp in [true, false] { var q = base(grp); q[kSecAttrAccount as String] = kid; SecItemDelete(q as CFDictionary) }
    }
    static func key(_ kid: String) -> SymmetricKey? {
        guard okKid(kid), let d = all()[kid], let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let raw = (j["raw"] as? String).flatMap({ Data(base64Encoded: $0) }), raw.count == 32 else { return nil }
        return SymmetricKey(data: raw)
    }

    /// 'hke1:<kid>:<iv>:<ciphertext+tag>' in the same format as WebCrypto AES-GCM in e2e.js (used for the live position)
    static func seal(_ s: String, kid: String, aad: String) -> String? {
        guard let k = key(kid), let box = try? AES.GCM.seal(Data(s.utf8), using: k, nonce: AES.GCM.Nonce(), authenticating: Data(aad.utf8)) else { return nil }
        return "hke1:\(kid):\(Data(box.nonce).base64EncodedString()):\((box.ciphertext + box.tag).base64EncodedString())"
    }

    /// opens 'hke1:<kid>:<iv>:<ciphertext+tag>' (used for the call's offer; same format as e2e.js sealS)
    static func open(_ s: String, aad: String) -> String? {
        let p = s.split(separator: ":", omittingEmptySubsequences: false).map(String.init)
        guard p.count == 4, p[0] == "hke1", let k = key(p[1]),
              let iv = Data(base64Encoded: p[2]), let ct = Data(base64Encoded: p[3]), ct.count > 16,
              let nonce = try? AES.GCM.Nonce(data: iv),
              let box = try? AES.GCM.SealedBox(nonce: nonce, ciphertext: ct.prefix(ct.count - 16), tag: ct.suffix(16)),
              let plain = try? AES.GCM.open(box, using: k, authenticating: Data(aad.utf8)) else { return nil }
        return String(data: plain, encoding: .utf8)
    }

    /// the key id inside a sealed string
    static func kidOf(_ s: String) -> String? {
        let p = s.split(separator: ":", omittingEmptySubsequences: false)
        return p.count == 4 && p[0] == "hke1" ? String(p[1]) : nil
    }
}
