import CoreLocation
import MapKit
import UIKit
import WebKit

/// Location in the chat (message "hkloc"; postMessage returns a Promise).
///   {op:"once", lang}                         -> {ok, lat, lng, acc, name} | {ok:false, err:"denied" | ...}
///   {op:"snap", lat, lng, w, h, span}         -> {ok, img:"data:image/jpeg;base64,..."}  an Apple Maps picture (no key)
///   {op:"live", until, k, base, me, rt, key, project}
///                                             -> {ok} : shares the position until `until` (ms), with the phone locked
///      too (background location, blue pill in the status bar), written straight to Firestore
///      couples/<cid>/chatmeta/live_<me> with the user's own sign-in (like HKCallKit), so it works while the page sleeps
///   {op:"stop"}                               -> {ok}
///   {op:"state"}                              -> {on, until, k}
///   {op:"maps", lat, lng, name, app}          -> opens Apple Maps (or Google Maps: app "google")
final class HKLoc: NSObject, WKScriptMessageHandlerWithReply, CLLocationManagerDelegate {
    static let shared = HKLoc()
    private let lm = CLLocationManager()
    private var authWait: [(Bool) -> Void] = []
    private var onceWait: [(CLLocation?, String?) -> Void] = []
    private var onceTimer: Timer?

    /// ek: the encrypted chat's key id (e2e.js): the position is then written encrypted (p), never as lat / lng
    private struct Live { let until: Date; let k: String; let doc: String; let rt: String; let key: String; var ek = ""; var me = "" }
    private var live: Live?
    private var lastSent: CLLocation?
    private var lastSentAt = Date.distantPast
    private var endTimer: Timer?
    private var beatTimer: Timer?
    private var sending = false
    private var queued: CLLocation?
    private var idTok = ""
    private var idExp = Date.distantPast

    /// background location is allowed only if Info.plist declares it (without it, turning it on would crash the app)
    private static let canBackground = (Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String] ?? []).contains("location")

    override init() {
        super.init()
        lm.delegate = self
        lm.desiredAccuracy = kCLLocationAccuracyBest
    }

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        let b = message.body as? [String: Any] ?? [:]
        let reply: ([String: Any]) -> Void = { replyHandler($0, nil) }
        switch b["op"] as? String ?? "" {
        case "once": once(lang: b["lang"] as? String ?? "ar", reply)
        case "snap": snap(b, reply)
        case "live": startLive(b, reply)
        case "stop": stopLive(tell: true); reply(["ok": true])
        case "state":
            reply(["on": live != nil, "until": (live?.until.timeIntervalSince1970 ?? 0) * 1000, "k": live?.k ?? ""])
        case "maps": maps(b); reply(["ok": true])
        default: replyHandler(nil, "unknown op")
        }
    }

    // MARK: permission

    private func authorize(_ cb: @escaping (Bool) -> Void) {
        switch lm.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways: cb(true)
        case .notDetermined:
            authWait.append(cb)
            if authWait.count == 1 { lm.requestWhenInUseAuthorization() }
        default: cb(false)
        }
    }

    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        let s = m.authorizationStatus
        if s == .notDetermined { return }
        let w = authWait; authWait = []
        w.forEach { $0(s == .authorizedWhenInUse || s == .authorizedAlways) }
        if live != nil, !(s == .authorizedWhenInUse || s == .authorizedAlways) { stopLive(tell: true) }
    }

    // MARK: the current position, once

    private func once(lang: String, _ reply: @escaping ([String: Any]) -> Void) {
        authorize { [weak self] ok in
            guard let self = self else { return }
            guard ok else { reply(["ok": false, "err": "denied"]); return }
            if let l = self.lm.location, -l.timestamp.timeIntervalSinceNow < 15, l.horizontalAccuracy >= 0, l.horizontalAccuracy <= 65 {
                self.answer(l, lang, reply); return
            }
            self.onceWait.append { l, err in
                guard let l = l else { reply(["ok": false, "err": err ?? "timeout"]); return }
                self.answer(l, lang, reply)
            }
            guard self.onceWait.count == 1 else { return }
            if self.live == nil { self.lm.requestLocation() }
            self.onceTimer?.invalidate()
            self.onceTimer = Timer.scheduledTimer(withTimeInterval: 15, repeats: false) { [weak self] _ in
                self?.finishOnce(self?.lm.location, "timeout")
            }
        }
    }

    private func finishOnce(_ l: CLLocation?, _ err: String?) {
        onceTimer?.invalidate(); onceTimer = nil
        let w = onceWait; onceWait = []
        w.forEach { $0(l, err) }
    }

    /// the position and, when the geocoder answers in time, a short place name (street, area, city)
    private func answer(_ l: CLLocation, _ lang: String, _ reply: @escaping ([String: Any]) -> Void) {
        var r: [String: Any] = ["ok": true, "lat": l.coordinate.latitude, "lng": l.coordinate.longitude, "acc": Int(l.horizontalAccuracy.rounded())]
        var done = false
        let finish = { (name: String?) in
            if done { return }
            done = true
            if let n = name, !n.isEmpty { r["name"] = n }
            reply(r)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { finish(nil) }
        CLGeocoder().reverseGeocodeLocation(l, preferredLocale: Locale(identifier: lang)) { pms, _ in
            DispatchQueue.main.async {
                guard let p = pms?.first else { finish(nil); return }
                var parts: [String] = []
                for s in [p.name, p.subLocality, p.locality] {
                    if let s = s, !s.isEmpty, !parts.contains(where: { $0.contains(s) || s.contains($0) }) { parts.append(s) }
                }
                finish(parts.prefix(3).joined(separator: "، "))
            }
        }
    }

    // MARK: map picture

    private func snap(_ b: [String: Any], _ reply: @escaping ([String: Any]) -> Void) {
        guard let lat = b["lat"] as? Double, let lng = b["lng"] as? Double else { reply(["ok": false, "err": "args"]); return }
        let w = max(40, min(1200, b["w"] as? Double ?? 260)), h = max(40, min(1600, b["h"] as? Double ?? 160))
        let span = max(80, min(50_000, b["span"] as? Double ?? 700))
        let o = MKMapSnapshotter.Options()
        let c = CLLocationCoordinate2D(latitude: lat, longitude: lng)
        o.region = MKCoordinateRegion(center: c, latitudinalMeters: span * h / max(w, h), longitudinalMeters: span * w / max(w, h))
        o.size = CGSize(width: w, height: h)
        // the screen's own scale first (3x on iPhone, 2x on iPad): a higher one is refused with "Invalid content scale"
        let ss = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.screen.scale }.first ?? 2
        var scales: [CGFloat] = []
        for x in [min(3, max(1, ss)), 2, 0] where !scales.contains(x) { scales.append(x) }
        shoot(o, scales, w, h, reply)
    }

    /// tries each scale in turn until MapKit draws the picture (the last one, 0, is MapKit's own default)
    private func shoot(_ o: MKMapSnapshotter.Options, _ scales: [CGFloat], _ w: Double, _ h: Double, _ reply: @escaping ([String: Any]) -> Void) {
        let sc = scales.first ?? 0
        if #available(iOS 17.0, *) {
            o.traitCollection = UITraitCollection { t in
                if sc > 0 { t.displayScale = sc }
                t.userInterfaceStyle = .light
            }
        } else {
            o.traitCollection = sc > 0
                ? UITraitCollection(traitsFrom: [UITraitCollection(displayScale: sc), UITraitCollection(userInterfaceStyle: .light)])
                : UITraitCollection(userInterfaceStyle: .light)
        }
        MKMapSnapshotter(options: o).start(with: .global(qos: .userInitiated)) { s, e in
            let d = s?.image.jpegData(compressionQuality: 0.82)
            DispatchQueue.main.async {
                if d == nil, scales.count > 1 {
                    NSLog("HKLOC snap at %.0fx failed (%@), trying again", sc, e.map { String(describing: $0) } ?? "")
                    self.shoot(o, Array(scales.dropFirst()), w, h, reply)
                    return
                }
                NSLog("HKLOC snap %dx%d @%.0fx -> %d bytes", Int(w), Int(h), sc, d?.count ?? 0)
                guard let d = d else { reply(["ok": false, "err": e.map { String(describing: $0) } ?? "snap"]); return }
                reply(["ok": true, "img": "data:image/jpeg;base64," + d.base64EncodedString()])
            }
        }
    }

    // MARK: live sharing

    private func startLive(_ b: [String: Any], _ reply: @escaping ([String: Any]) -> Void) {
        guard Self.canBackground else { reply(["ok": false, "err": "unsupported"]); return }
        guard let until = b["until"] as? Double, let k = b["k"] as? String, let base = b["base"] as? String,
              let me = b["me"] as? String, let rt = b["rt"] as? String, let key = b["key"] as? String,
              let pj = b["project"] as? String, until > Date().timeIntervalSince1970 * 1000 else {
            reply(["ok": false, "err": "args"]); return
        }
        authorize { [weak self] ok in
            guard let self = self else { return }
            guard ok else { reply(["ok": false, "err": "denied"]); return }
            if self.live?.k != k { self.lastSent = nil; self.lastSentAt = .distantPast }
            self.live = Live(until: Date(timeIntervalSince1970: until / 1000), k: k,
                             doc: "projects/\(pj)/databases/(default)/documents/\(base)chatmeta/live_\(me)", rt: rt, key: key,
                             ek: b["ek"] as? String ?? "", me: me)
            self.lm.allowsBackgroundLocationUpdates = true
            self.lm.showsBackgroundLocationIndicator = true
            self.lm.pausesLocationUpdatesAutomatically = false
            self.lm.distanceFilter = 8
            self.lm.startUpdatingLocation()
            self.endTimer?.invalidate()
            self.endTimer = Timer.scheduledTimer(withTimeInterval: max(1, self.live!.until.timeIntervalSinceNow), repeats: false) { [weak self] _ in
                self?.stopLive(tell: true)
            }
            // standing still sends nothing new: say "still here" once a minute so the partner sees it is live
            self.beatTimer?.invalidate()
            self.beatTimer = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in
                guard let self = self, self.live != nil, Date().timeIntervalSince(self.lastSentAt) >= 58, let l = self.lm.location else { return }
                self.send(l)
            }
            if let l = self.lm.location, -l.timestamp.timeIntervalSinceNow < 30 { self.send(l) }
            NSLog("HKLOC live on until %@", self.live!.until.description)
            reply(["ok": true])
        }
    }

    private func stopLive(tell: Bool) {
        guard let lv = live else { return }
        live = nil
        endTimer?.invalidate(); endTimer = nil
        beatTimer?.invalidate(); beatTimer = nil
        lm.stopUpdatingLocation()
        lm.allowsBackgroundLocationUpdates = false
        queued = nil
        NSLog("HKLOC live off")
        if tell { write(lv, fields: ["on": ["booleanValue": false], "k": ["stringValue": lv.k]], mask: ["on"]) { _ in } }
    }

    func locationManager(_ m: CLLocationManager, didUpdateLocations ls: [CLLocation]) {
        guard let l = ls.last else { return }
        if !onceWait.isEmpty, l.horizontalAccuracy >= 0 { finishOnce(l, nil) }
        guard let lv = live else { return }
        if Date() >= lv.until { stopLive(tell: true); return }
        guard l.horizontalAccuracy >= 0, l.horizontalAccuracy < 250 else { return }
        let moved = lastSent.map { l.distance(from: $0) } ?? .infinity
        let age = Date().timeIntervalSince(lastSentAt)
        // often enough to follow a car, seldom enough for the database (each write is read by both phones)
        if lastSent == nil || age >= 58 || (moved >= 12 && age >= 6) { send(l) }
    }

    func locationManager(_ m: CLLocationManager, didFailWithError e: Error) {
        if (e as? CLError)?.code == .locationUnknown { return }
        if !onceWait.isEmpty { finishOnce(nil, String(describing: e)) }
    }

    private func send(_ l: CLLocation) {
        guard let lv = live else { return }
        if sending { queued = l; return }
        sending = true
        lastSent = l
        lastSentAt = Date()
        var f: [String: Any] = [
            "lat": ["doubleValue": l.coordinate.latitude], "lng": ["doubleValue": l.coordinate.longitude],
            "acc": ["integerValue": String(Int(l.horizontalAccuracy.rounded()))],
            "t": ["integerValue": String(Int64(Date().timeIntervalSince1970 * 1000))],
            "until": ["integerValue": String(Int64(lv.until.timeIntervalSince1970 * 1000))],
            "on": ["booleanValue": true], "k": ["stringValue": lv.k]]
        // encrypted chat: only the partner's phone can read where we are (same format as e2e.js liveOut)
        if !lv.ek.isEmpty {
            let pos = String(format: "{\"lat\":%.7f,\"lng\":%.7f,\"acc\":%d}", l.coordinate.latitude, l.coordinate.longitude, Int(l.horizontalAccuracy.rounded()))
            guard let p = HKE2E.seal(pos, kid: lv.ek, aad: "live|\(lv.me)") else { sending = false; return }
            f["lat"] = nil; f["lng"] = nil; f["acc"] = nil
            f["p"] = ["stringValue": p]
        }
        write(lv, fields: f, mask: nil) { [weak self] _ in
            guard let self = self else { return }
            self.sending = false
            if let q = self.queued { self.queued = nil; self.send(q) }
        }
    }

    // MARK: Firestore REST with the user's own sign-in

    private func token(_ lv: Live, force: Bool = false, _ cb: @escaping (String?) -> Void) {
        if !force, !idTok.isEmpty, idExp > Date().addingTimeInterval(60) { cb(idTok); return }
        var r = URLRequest(url: URL(string: "https://securetoken.googleapis.com/v1/token?key=\(lv.key)")!)
        r.httpMethod = "POST"
        r.timeoutInterval = 10
        r.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        r.setValue(Bundle.main.bundleIdentifier, forHTTPHeaderField: "X-Ios-Bundle-Identifier")
        var allowed = CharacterSet.alphanumerics; allowed.insert(charactersIn: "-._~")
        r.httpBody = "grant_type=refresh_token&refresh_token=\(lv.rt.addingPercentEncoding(withAllowedCharacters: allowed) ?? lv.rt)".data(using: .utf8)
        URLSession.shared.dataTask(with: r) { data, _, _ in
            let j = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
            DispatchQueue.main.async {
                guard let t = j?["id_token"] as? String else { cb(nil); return }
                self.idTok = t
                self.idExp = Date().addingTimeInterval(Double(j?["expires_in"] as? String ?? "") ?? 3600)
                cb(t)
            }
        }.resume()
    }

    private func write(_ lv: Live, fields: [String: Any], mask: [String]?, retry: Bool = true, _ cb: @escaping (Bool) -> Void) {
        token(lv, force: !retry) { [weak self] tok in
            guard let self = self, let tok = tok else { cb(false); return }
            let q = mask.map { "?" + $0.map { "updateMask.fieldPaths=\($0)" }.joined(separator: "&") } ?? ""
            guard let url = URL(string: "https://firestore.googleapis.com/v1/\(lv.doc)\(q)"),
                  let body = try? JSONSerialization.data(withJSONObject: ["fields": fields]) else { cb(false); return }
            var r = URLRequest(url: url)
            r.httpMethod = "PATCH"
            r.timeoutInterval = 12
            r.setValue("Bearer \(tok)", forHTTPHeaderField: "Authorization")
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = body
            URLSession.shared.dataTask(with: r) { _, resp, _ in
                let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
                DispatchQueue.main.async {
                    if code == 401 && retry { self.write(lv, fields: fields, mask: mask, retry: false, cb); return }
                    if code != 200 { NSLog("HKLOC write http=%d", code) }
                    cb(code == 200)
                }
            }.resume()
        }
    }

    // MARK: open in a maps app

    private func maps(_ b: [String: Any]) {
        guard let lat = b["lat"] as? Double, let lng = b["lng"] as? Double else { return }
        let c = CLLocationCoordinate2D(latitude: lat, longitude: lng)
        if (b["app"] as? String) == "google" {
            let web = URL(string: "https://www.google.com/maps/search/?api=1&query=\(lat),\(lng)")!
            if let g = URL(string: "comgooglemaps://?q=\(lat),\(lng)&center=\(lat),\(lng)&zoom=16") {
                UIApplication.shared.open(g) { ok in if !ok { UIApplication.shared.open(web) } }
            } else { UIApplication.shared.open(web) }
            return
        }
        let it = MKMapItem(placemark: MKPlacemark(coordinate: c))
        if let n = b["name"] as? String, !n.isEmpty { it.name = n }
        it.openInMaps(launchOptions: [MKLaunchOptionsMapCenterKey: NSValue(mkCoordinate: c),
                                      MKLaunchOptionsMapSpanKey: NSValue(mkCoordinateSpan: MKCoordinateSpan(latitudeDelta: 0.008, longitudeDelta: 0.008))])
    }
}
