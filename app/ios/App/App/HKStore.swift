import Foundation
import StoreKit
import WebKit

/// Subscription prices and purchases straight from the App Store (StoreKit 2).
/// The page (src/paywall.js) uses this when RevenueCat can't give the prices, so the subscription screen never
/// depends on one service only (App Review 2.1(b), 2026-12-17: the reviewer's iPad showed no subscriptions).
/// The page calls window.webkit.messageHandlers.hkstore.postMessage({op: ...}) and gets a Promise back:
///   {op:"products", ids:[...]}  -> {products:[{identifier, priceString, price, currencyCode, title}], sf}
///   {op:"buy", id}              -> {ok, id, exp (ms), cancelled, pending, err}
///   {op:"restore"}              -> {ok, id, exp (ms)}   (asks the App Store to sync first)
///   {op:"sf"}                   -> {sf}                 (App Store country of the signed-in account)
final class HKStore: NSObject, WKScriptMessageHandlerWithReply {
    static let shared = HKStore()

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let body = message.body as? [String: Any] ?? [:]
        let op = body["op"] as? String ?? ""
        NSLog("HKSTORE op=%@", op)
        Task { @MainActor in
            do {
                switch op {
                case "products": replyHandler(try await Self.products(body["ids"] as? [String] ?? []), nil)
                case "buy": replyHandler(try await Self.buy(body["id"] as? String ?? ""), nil)
                case "restore": replyHandler(try await Self.restore(), nil)
                case "sf": replyHandler(["sf": await Self.storefront()], nil)
                default: replyHandler(nil, "unknown op \(op)")
                }
            } catch {
                NSLog("HKSTORE op=%@ error=%@", op, String(describing: error))
                replyHandler(nil, String(describing: error))
            }
        }
    }

    private static func storefront() async -> String { await Storefront.current?.countryCode ?? "" }

    private static func info(_ p: Product) -> [String: Any] {
        ["identifier": p.id, "priceString": p.displayPrice,
         "price": NSDecimalNumber(decimal: p.price).doubleValue,
         "currencyCode": p.priceFormatStyle.currencyCode, "title": p.displayName]
    }

    private static func ms(_ d: Date?) -> Double { (d?.timeIntervalSince1970 ?? 0) * 1000 }

    static func products(_ ids: [String]) async throws -> [String: Any] {
        let ps = try await Product.products(for: ids)
        let sf = await storefront()
        NSLog("HKSTORE products %d of %d sf=%@ %@", ps.count, ids.count, sf, ps.map { "\($0.id)=\($0.displayPrice)" }.joined(separator: " "))
        return ["products": ps.map(info), "sf": sf]
    }

    static func buy(_ id: String) async throws -> [String: Any] {
        guard let p = try await Product.products(for: [id]).first else {
            return ["ok": false, "err": "product not found", "sf": await storefront()]
        }
        switch try await p.purchase() {
        case .success(let v):
            switch v {
            case .verified(let t):
                await t.finish()
                return ["ok": true, "id": t.productID, "exp": ms(t.expirationDate)]
            case .unverified(_, let e):
                return ["ok": false, "err": "unverified \(e)"]
            }
        case .userCancelled: return ["ok": false, "cancelled": true]
        case .pending: return ["ok": false, "pending": true]
        @unknown default: return ["ok": false, "err": "unknown result"]
        }
    }

    static func restore() async throws -> [String: Any] {
        try? await AppStore.sync()
        var best: Transaction?
        for await v in Transaction.currentEntitlements {
            guard case .verified(let t) = v, t.productType == .autoRenewable, t.revocationDate == nil else { continue }
            if best == nil || (t.expirationDate ?? .distantPast) > (best?.expirationDate ?? .distantPast) { best = t }
        }
        guard let t = best else { return ["ok": false] }
        return ["ok": true, "id": t.productID, "exp": ms(t.expirationDate)]
    }
}
