import UIKit
import ImageIO
import UniformTypeIdentifiers

/// "حكايتنا" in the system share sheet (Photos → Share, and any app that shares photos or videos).
/// The person picks "our chat" or "our album"; the photos/videos are copied into the shared App Group folder
/// (<group>/share/<ms>-<uuid>/ + manifest.json, written last) and the app is opened. In the app,
/// HKShareIn.swift picks the folder up and the page sends them (window.__hkShareIn).
final class ShareViewController: UIViewController {
    static let group = "group.com.hikayatna.app"

    private enum Kind { case image, movie }
    private struct Item { let provider: NSItemProvider; let kind: Kind }

    private var items: [Item] = []
    private let titleL = UILabel()
    private let subL = UILabel()
    private let strip = UIScrollView()
    private let thumbs = UIStackView()
    private let chatB = UIButton(type: .custom)
    private let albumB = UIButton(type: .custom)
    private let cancelB = UIButton(type: .system)
    private let noteL = UILabel()
    private let col = UIStackView()
    private var busy = false
    private var spin: UIActivityIndicatorView?
    private var goB: UIButton?
    private var hostLeft = false

    private static let pink = UIColor(red: 0xE0 / 255, green: 0x33 / 255, blue: 0x6A / 255, alpha: 1)
    private static let purple = UIColor(red: 0x7C / 255, green: 0x3A / 255, blue: 0xED / 255, alpha: 1)

    // the language the app is set to (the app writes it to <group>/lang), else the phone's
    private lazy var lang: String = {
        if let box = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.group),
           let s = try? String(contentsOf: box.appendingPathComponent("lang"), encoding: .utf8) {
            let l = s.trimmingCharacters(in: .whitespacesAndNewlines)
            if ["ar", "en", "tr"].contains(l) { return l }
        }
        let p = (Locale.preferredLanguages.first ?? "en").lowercased()
        return p.hasPrefix("ar") ? "ar" : p.hasPrefix("tr") ? "tr" : "en"
    }()
    private func t(_ ar: String, _ en: String, _ tr: String) -> String { lang == "ar" ? ar : lang == "tr" ? tr : en }

    // MARK: setup
    // iOS shows a share extension inside its own sheet (it slides in, and swiping it down cancels), so this view
    // simply fills that sheet: title + Cancel on top, the pictures, then the two choices.

    private var stripW: CGFloat = 0
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        // a few pictures sit in the middle; a long row starts at the reading side (again whenever the sheet resizes)
        strip.layoutIfNeeded()
        let sw = strip.bounds.width
        if sw > 0, sw != stripW {
            stripW = sw
            strip.contentOffset.x = lang == "ar" ? max(0, strip.contentSize.width - sw) : 0
        }
        // on iPad the sheet takes the size of what is in it
        let h = col.systemLayoutSizeFitting(CGSize(width: 480 - 40, height: 0), withHorizontalFittingPriority: .required, verticalFittingPriority: .fittingSizeLevel).height + 20 + 24
        if abs(preferredContentSize.height - h) > 1 { preferredContentSize = CGSize(width: 480, height: h) }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let dir: UISemanticContentAttribute = lang == "ar" ? .forceRightToLeft : .forceLeftToRight
        view.semanticContentAttribute = dir

        for case let ext as NSExtensionItem in extensionContext?.inputItems ?? [] {
            for p in ext.attachments ?? [] {
                if p.hasItemConformingToTypeIdentifier(UTType.movie.identifier) { items.append(Item(provider: p, kind: .movie)) }
                else if p.hasItemConformingToTypeIdentifier(UTType.image.identifier) { items.append(Item(provider: p, kind: .image)) }
            }
        }
        items = Array(items.prefix(10))

        titleL.text = t("شارك بحكايتنا", "Share to Hikayatna", "Hikayatna'da paylaş")
        titleL.font = .systemFont(ofSize: 17, weight: .bold)
        titleL.textAlignment = .center
        cancelB.setTitle(t("إلغاء", "Cancel", "İptal"), for: .normal)
        cancelB.titleLabel?.font = .systemFont(ofSize: 17)
        cancelB.setTitleColor(Self.pink, for: .normal)
        cancelB.addTarget(self, action: #selector(cancelTap), for: .touchUpInside)
        let bar = UIView()
        bar.semanticContentAttribute = dir
        for v in [titleL, cancelB] as [UIView] { v.translatesAutoresizingMaskIntoConstraints = false; bar.addSubview(v) }
        NSLayoutConstraint.activate([
            bar.heightAnchor.constraint(equalToConstant: 30),
            titleL.centerXAnchor.constraint(equalTo: bar.centerXAnchor), titleL.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            cancelB.leadingAnchor.constraint(equalTo: bar.leadingAnchor), cancelB.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            titleL.leadingAnchor.constraint(greaterThanOrEqualTo: cancelB.trailingAnchor, constant: 8),
        ])

        thumbs.axis = .horizontal
        thumbs.spacing = 10
        thumbs.translatesAutoresizingMaskIntoConstraints = false
        thumbs.semanticContentAttribute = dir
        strip.showsHorizontalScrollIndicator = false
        strip.alwaysBounceHorizontal = items.count > 3
        strip.clipsToBounds = false
        strip.semanticContentAttribute = .forceLeftToRight   // plain left-to-right geometry; the row itself is in reading order
        strip.addSubview(thumbs)
        // equal spacers at both ends: a short row sits in the middle, a long one scrolls
        let sp1 = UIView(), sp2 = UIView()
        thumbs.addArrangedSubview(sp1)
        for (i, it) in items.enumerated() { thumbs.addArrangedSubview(thumb(i, it)) }
        thumbs.addArrangedSubview(sp2)
        sp1.widthAnchor.constraint(equalTo: sp2.widthAnchor).isActive = true

        subL.text = countText()
        subL.font = .systemFont(ofSize: 14, weight: .medium)
        subL.textColor = .secondaryLabel
        subL.textAlignment = .center

        style(chatB, t("ابعت بمحادثتنا", "Send in our chat", "Sohbetimizde gönder"), "bubble.left.and.bubble.right.fill", Self.pink)
        style(albumB, t("ضيف لألبومنا", "Add to our album", "Albümümüze ekle"), "photo.on.rectangle.angled", Self.purple)
        chatB.addTarget(self, action: #selector(chatTap), for: .touchUpInside)
        albumB.addTarget(self, action: #selector(albumTap), for: .touchUpInside)
        let imgs = items.filter { $0.kind == .image }.count
        if imgs == 0 { albumB.isEnabled = false; albumB.alpha = 0.4 }

        noteL.font = .systemFont(ofSize: 13, weight: .medium)
        noteL.textColor = .secondaryLabel
        noteL.numberOfLines = 0
        noteL.textAlignment = .center
        noteL.text = imgs < items.count ? t("الفيديوهات بتنبعت بالمحادثة بس، مش بالألبوم", "Videos can go to the chat only, not the album", "Videolar albüme değil, yalnızca sohbete gönderilebilir") : nil
        noteL.isHidden = noteL.text == nil

        for v in [bar, strip, subL, chatB, albumB, noteL] as [UIView] { col.addArrangedSubview(v) }
        col.axis = .vertical
        col.spacing = 12
        col.setCustomSpacing(20, after: bar)
        col.setCustomSpacing(10, after: strip)
        col.setCustomSpacing(22, after: subL)
        col.translatesAutoresizingMaskIntoConstraints = false
        col.semanticContentAttribute = dir
        view.addSubview(col)

        let g = view.safeAreaLayoutGuide
        let bottom = col.bottomAnchor.constraint(lessThanOrEqualTo: g.bottomAnchor, constant: -16)
        NSLayoutConstraint.activate([
            col.topAnchor.constraint(equalTo: view.topAnchor, constant: 20),
            col.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 20),
            col.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -20),
            bottom,
            strip.heightAnchor.constraint(equalToConstant: 108),
            thumbs.topAnchor.constraint(equalTo: strip.contentLayoutGuide.topAnchor),
            thumbs.bottomAnchor.constraint(equalTo: strip.contentLayoutGuide.bottomAnchor),
            thumbs.leftAnchor.constraint(equalTo: strip.contentLayoutGuide.leftAnchor),
            thumbs.rightAnchor.constraint(equalTo: strip.contentLayoutGuide.rightAnchor),
            thumbs.heightAnchor.constraint(equalTo: strip.frameLayoutGuide.heightAnchor),
            thumbs.widthAnchor.constraint(greaterThanOrEqualTo: strip.frameLayoutGuide.widthAnchor),
            chatB.heightAnchor.constraint(equalToConstant: 56), albumB.heightAnchor.constraint(equalToConstant: 56),
        ])

        let h = col.systemLayoutSizeFitting(CGSize(width: 480 - 40, height: 0), withHorizontalFittingPriority: .required, verticalFittingPriority: .fittingSizeLevel).height + 20 + 24
        preferredContentSize = CGSize(width: 480, height: h)

        // the host app went to the background: our app is opening
        NotificationCenter.default.addObserver(self, selector: #selector(hostResign), name: .NSExtensionHostWillResignActive, object: nil)
    }

    private func countText() -> String {
        let i = items.filter { $0.kind == .image }.count, v = items.count - i
        var parts: [String] = []
        if i > 0 { parts.append(lang == "ar" ? (i == 1 ? "صورة" : i == 2 ? "صورتين" : "\(i) صور") : lang == "tr" ? "\(i) fotoğraf" : (i == 1 ? "1 photo" : "\(i) photos")) }
        if v > 0 { parts.append(lang == "ar" ? (v == 1 ? "فيديو" : v == 2 ? "فيديوين" : "\(v) فيديوهات") : lang == "tr" ? "\(v) video" : (v == 1 ? "1 video" : "\(v) videos")) }
        return parts.joined(separator: " · ")
    }

    private func style(_ b: UIButton, _ title: String, _ symbol: String, _ color: UIColor) {
        b.backgroundColor = color
        b.layer.cornerRadius = 17
        if #available(iOS 13.0, *) { b.layer.cornerCurve = .continuous }
        b.setTitle(title, for: .normal)
        b.setTitleColor(.white, for: .normal)
        b.titleLabel?.font = .systemFont(ofSize: 17, weight: .bold)
        let cfg = UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold)
        b.setImage(UIImage(systemName: symbol, withConfiguration: cfg), for: .normal)
        b.tintColor = .white
        b.adjustsImageWhenHighlighted = false
        b.semanticContentAttribute = lang == "ar" ? .forceRightToLeft : .forceLeftToRight
        let gap: CGFloat = 5
        b.imageEdgeInsets = UIEdgeInsets(top: 0, left: -gap, bottom: 0, right: gap)
        b.titleEdgeInsets = UIEdgeInsets(top: 0, left: gap, bottom: 0, right: -gap)
        if lang == "ar" { swap(&b.imageEdgeInsets, &b.titleEdgeInsets) }
        b.addTarget(self, action: #selector(press(_:)), for: [.touchDown, .touchDragEnter])
        b.addTarget(self, action: #selector(release(_:)), for: [.touchUpInside, .touchUpOutside, .touchDragExit, .touchCancel])
    }

    @objc private func press(_ b: UIButton) {
        UIView.animate(withDuration: 0.12, delay: 0, options: [.allowUserInteraction, .beginFromCurrentState]) { b.transform = CGAffineTransform(scaleX: 0.97, y: 0.97) }
    }
    @objc private func release(_ b: UIButton) {
        UIView.animate(withDuration: 0.35, delay: 0, usingSpringWithDamping: 0.6, initialSpringVelocity: 0, options: [.allowUserInteraction, .beginFromCurrentState]) { b.transform = .identity }
    }

    private func thumb(_ i: Int, _ it: Item) -> UIView {
        let v = UIImageView()
        v.contentMode = .scaleAspectFill
        v.clipsToBounds = true
        v.layer.cornerRadius = 14
        if #available(iOS 13.0, *) { v.layer.cornerCurve = .continuous }
        v.backgroundColor = UIColor.secondarySystemFill
        v.alpha = 0
        v.translatesAutoresizingMaskIntoConstraints = false
        v.widthAnchor.constraint(equalToConstant: 108).isActive = true
        if it.kind == .movie {
            let p = UIImageView(image: UIImage(systemName: "play.circle.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 24, weight: .semibold)))
            p.tintColor = .white
            p.layer.shadowColor = UIColor.black.cgColor
            p.layer.shadowOpacity = 0.35
            p.layer.shadowRadius = 4
            p.layer.shadowOffset = .zero
            p.translatesAutoresizingMaskIntoConstraints = false
            v.addSubview(p)
            NSLayoutConstraint.activate([p.centerXAnchor.constraint(equalTo: v.centerXAnchor), p.centerYAnchor.constraint(equalTo: v.centerYAnchor)])
        }
        let ty = it.kind == .movie ? UTType.movie.identifier : UTType.image.identifier
        let show: (UIImage?) -> Void = { img in
            DispatchQueue.main.async {
                v.image = img
                UIView.animate(withDuration: 0.25, delay: 0.03 * Double(i), options: [.allowUserInteraction]) { v.alpha = 1 }
            }
        }
        // small preview, without decoding the whole photo
        it.provider.loadPreviewImage(options: [NSItemProviderPreferredImageSizeKey: CGSize(width: 324, height: 324)]) { obj, _ in
            if let img = obj as? UIImage { show(img); return }
            if it.kind == .image {
                it.provider.loadFileRepresentation(forTypeIdentifier: ty) { url, _ in
                    show(url.flatMap { Self.downscaled($0, 324) }.map { UIImage(cgImage: $0) })
                }
            } else { show(nil) }
        }
        return v
    }

    // MARK: actions

    @objc private func chatTap() { go("chat", chatB) }
    @objc private func albumTap() { go("album", albumB) }

    @objc private func cancelTap() {
        guard !busy else { return }
        extensionContext?.cancelRequest(withError: NSError(domain: "HKShare", code: 0))
    }

    private func go(_ to: String, _ b: UIButton) {
        guard !busy, !items.isEmpty else { return }
        busy = true
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        let other = b === chatB ? albumB : chatB
        let title = b.title(for: .normal)
        UIView.animate(withDuration: 0.2) { other.alpha = 0.35; self.cancelB.alpha = 0.35 }
        b.setTitle(t("عم نجهّز…", "Preparing…", "Hazırlanıyor…"), for: .normal)
        let sp = UIActivityIndicatorView(style: .medium)
        sp.color = .white
        sp.translatesAutoresizingMaskIntoConstraints = false
        b.addSubview(sp)
        NSLayoutConstraint.activate([sp.centerYAnchor.constraint(equalTo: b.centerYAnchor), sp.trailingAnchor.constraint(equalTo: b.trailingAnchor, constant: -16)])
        sp.startAnimating()
        spin = sp
        goB = b
        let list = to == "album" ? items.filter { $0.kind == .image } : items
        DispatchQueue.global(qos: .userInitiated).async {
            let ok = self.prepare(to, list)
            DispatchQueue.main.async {
                guard ok else {
                    sp.removeFromSuperview()
                    self.busy = false
                    b.setTitle(title, for: .normal)
                    UIView.animate(withDuration: 0.2) { other.alpha = other.isEnabled ? 1 : 0.4; self.cancelB.alpha = 1 }
                    self.note(self.t("ما قدرنا نجهّز الملفات، جرّب كمان مرة", "Couldn't prepare the files, try again", "Dosyalar hazırlanamadı, tekrar dene"))
                    return
                }
                self.openApp()
            }
        }
    }

    private func note(_ s: String) {
        noteL.text = s
        if noteL.isHidden {
            noteL.alpha = 0
            UIView.animate(withDuration: 0.3) { self.noteL.isHidden = false; self.view.layoutIfNeeded() }
            UIView.animate(withDuration: 0.25, delay: 0.1) { self.noteL.alpha = 1 }
        }
    }

    /// Opens حكايتنا (hikayatna://share). If iOS doesn't let the share sheet open it, the photos wait in the
    /// shared folder and the app sends them the next time it is opened, so say that.
    private func openApp() {
        let url = URL(string: "hikayatna://share")!
        var r: UIResponder? = self
        var asked = false
        while let x = r {
            if let app = x as? UIApplication {
                // UIApplication.open isn't offered to extensions at compile time: call the same public method at run time
                let sel = NSSelectorFromString("openURL:options:completionHandler:")
                if app.responds(to: sel) {
                    typealias Open = @convention(c) (AnyObject, Selector, NSURL, NSDictionary, (@convention(block) (Bool) -> Void)?) -> Void
                    let f = unsafeBitCast(app.method(for: sel), to: Open.self)
                    f(app, sel, url as NSURL, NSDictionary(), nil)
                    asked = true
                }
                break
            }
            r = x.next
        }
        goB?.setTitle(t("عم نفتح حكايتنا…", "Opening Hikayatna…", "Hikayatna açılıyor…"), for: .normal)
        // iOS can take a few seconds to bring the app up; only then say "open it yourself"
        DispatchQueue.main.asyncAfter(deadline: .now() + (asked ? 4 : 0.1)) {
            if self.hostLeft { self.finish(); return }
            self.readyNote()
        }
    }

    @objc private func hostResign() {
        hostLeft = true
        if busy { finish() }
    }

    private var finished = false
    private func finish() {
        guard !finished else { return }
        finished = true
        extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
    }

    /// iOS didn't open the app: everything is saved, it goes out as soon as حكايتنا is opened
    private func readyNote() {
        guard !finished else { return }
        spin?.removeFromSuperview()
        albumB.isHidden = true
        cancelB.isHidden = true
        chatB.alpha = 1
        chatB.setImage(nil, for: .normal)
        chatB.imageEdgeInsets = .zero
        chatB.titleEdgeInsets = .zero
        chatB.setTitle(t("تمام", "OK", "Tamam"), for: .normal)
        chatB.removeTarget(nil, action: nil, for: .touchUpInside)
        chatB.addTarget(self, action: #selector(doneTap), for: .touchUpInside)
        note(t("جاهز ✓ افتح حكايتنا وبتنبعت لحالها", "Ready ✓ Open Hikayatna and it will be sent", "Hazır ✓ Hikayatna'yı aç, kendiliğinden gönderilecek"))
        noteL.textColor = .label
        noteL.font = .systemFont(ofSize: 16, weight: .bold)
        UIView.animate(withDuration: 0.3) { self.view.layoutIfNeeded() }
    }

    @objc private func doneTap() { finish() }

    // MARK: files

    /// Copies the items into <group>/share/<ms>-<uuid>/ and writes manifest.json last (the app only takes complete folders).
    private func prepare(_ to: String, _ list: [Item]) -> Bool {
        let fm = FileManager.default
        guard let box = fm.containerURL(forSecurityApplicationGroupIdentifier: Self.group) else { NSLog("HKSHARE no app group"); return false }
        let dir = box.appendingPathComponent("share", isDirectory: true)
            .appendingPathComponent("\(Int64(Date().timeIntervalSince1970 * 1000))-\(UUID().uuidString)", isDirectory: true)
        do { try fm.createDirectory(at: dir, withIntermediateDirectories: true) } catch { NSLog("HKSHARE mkdir %@", "\(error)"); return false }
        var files: [[String: String]] = []
        for (i, it) in list.enumerated() {
            let sem = DispatchSemaphore(value: 0)
            if it.kind == .movie {
                it.provider.loadFileRepresentation(forTypeIdentifier: UTType.movie.identifier) { url, err in
                    defer { sem.signal() }
                    guard let url = url else { NSLog("HKSHARE movie %@", "\(String(describing: err))"); return }
                    let ext = url.pathExtension.isEmpty ? "mov" : url.pathExtension.lowercased()
                    let dst = dir.appendingPathComponent("\(i + 1).\(ext)")
                    do {
                        try fm.copyItem(at: url, to: dst)
                        let mime = ext == "mp4" ? "video/mp4" : ext == "m4v" ? "video/x-m4v" : "video/quicktime"
                        files.append(["name": dst.lastPathComponent, "mime": mime])
                    } catch { NSLog("HKSHARE copy %@", "\(error)") }
                }
            } else {
                let dst = dir.appendingPathComponent("\(i + 1).jpg")
                it.provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
                    if let url = url, let cg = Self.downscaled(url, 2560), Self.writeJPEG(cg, dst) {
                        files.append(["name": dst.lastPathComponent, "mime": "image/jpeg"])
                        sem.signal()
                        return
                    }
                    // some apps only give the picture itself (a UIImage or bytes), not a file
                    it.provider.loadItem(forTypeIdentifier: UTType.image.identifier, options: nil) { obj, _ in
                        defer { sem.signal() }
                        var cg: CGImage?
                        if let u = obj as? URL { cg = Self.downscaled(u, 2560) }
                        else if let d = obj as? Data, let src = CGImageSourceCreateWithData(d as CFData, nil) { cg = Self.thumb(src, 2560) }
                        else if let img = obj as? UIImage, let d = img.jpegData(compressionQuality: 0.92), let src = CGImageSourceCreateWithData(d as CFData, nil) { cg = Self.thumb(src, 2560) }
                        if let cg = cg, Self.writeJPEG(cg, dst) { files.append(["name": dst.lastPathComponent, "mime": "image/jpeg"]) }
                    }
                }
            }
            sem.wait()
        }
        guard !files.isEmpty,
              let data = try? JSONSerialization.data(withJSONObject: ["to": to, "files": files]) else {
            try? fm.removeItem(at: dir)
            return false
        }
        do { try data.write(to: dir.appendingPathComponent("manifest.json"), options: .atomic) } catch { try? fm.removeItem(at: dir); return false }
        NSLog("HKSHARE ready %@ %d files", to, files.count)
        return true
    }

    private static func downscaled(_ url: URL, _ max: Int) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        return thumb(src, max)
    }

    /// decodes only what is needed for `max` pixels on the long side, upright (share extensions have little memory)
    private static func thumb(_ src: CGImageSource, _ max: Int) -> CGImage? {
        let o: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: max,
        ]
        return CGImageSourceCreateThumbnailAtIndex(src, 0, o as CFDictionary)
    }

    private static func writeJPEG(_ cg: CGImage, _ dst: URL) -> Bool {
        guard let d = CGImageDestinationCreateWithURL(dst as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else { return false }
        CGImageDestinationAddImage(d, cg, [kCGImageDestinationLossyCompressionQuality: 0.9] as CFDictionary)
        return CGImageDestinationFinalize(d)
    }
}
