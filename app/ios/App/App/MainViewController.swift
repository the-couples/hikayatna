import UIKit
import WebKit
import Capacitor

/// Root view controller (created by SceneDelegate).
/// The page itself scrolls inside a web container (#hkscr), which gets the
/// native iOS rubber-band bounce on its own, so the outer WebView must NOT
/// bounce: that keeps the bottom navigation bar perfectly fixed.
///
/// Keyboard: iOS tells us the keyboard's final height and animation duration
/// the moment it STARTS moving; we pass them to the page (window.__hkKb) so the
/// chat slides together with the keyboard instead of jumping after it.
/// While the chat is open the page asks us (message "hkkb" {pin:true}) to keep
/// the WebView from scrolling the whole page up to reveal the text field.
class MainViewController: CAPBridgeViewController, WKScriptMessageHandler {
    private var pinDoc = false
    private var kbHeight: CGFloat = -1
    private var kbObserver: NSObjectProtocol?
    private var offsetObserver: NSKeyValueObservation?

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let wv = webView else { return }
        wv.scrollView.bounces = false
        wv.scrollView.alwaysBounceVertical = false
        wv.configuration.userContentController.add(WeakScriptHandler(self), name: "hkkb")
        hideKeyboardAccessoryBar(wv)
        kbObserver = NotificationCenter.default.addObserver(
            forName: UIResponder.keyboardWillChangeFrameNotification, object: nil, queue: .main
        ) { [weak self] note in
            self?.keyboardWillChange(note)
        }
        offsetObserver = wv.scrollView.observe(\.contentOffset, options: [.new]) { [weak self] sv, _ in
            guard let self = self, self.pinDoc, sv.contentOffset != .zero else { return }
            sv.contentOffset = .zero
        }
    }

    deinit {
        if let o = kbObserver { NotificationCenter.default.removeObserver(o) }
        offsetObserver?.invalidate()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "hkkb", let body = message.body as? [String: Any] else { return }
        if let pin = body["pin"] as? Bool {
            pinDoc = pin
            if pin, let sv = webView?.scrollView, sv.contentOffset != .zero { sv.contentOffset = .zero }
        }
    }

    private func keyboardWillChange(_ note: Notification) {
        guard let wv = webView, let info = note.userInfo,
              let end = (info[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue else { return }
        let duration = (info[UIResponder.keyboardAnimationDurationUserInfoKey] as? NSNumber)?.doubleValue ?? 0.25
        let space = wv.window?.screen.coordinateSpace ?? UIScreen.main.coordinateSpace
        let frame = wv.convert(end, from: space)
        var h = wv.bounds.intersection(frame).height
        // floating / undocked keyboard (iPad) does not cover the bottom of the page
        if frame.maxY < wv.bounds.maxY - 1 || frame.width < wv.bounds.width * 0.9 { h = 0 }
        h = max(0, min(h, wv.bounds.height))
        if abs(h - kbHeight) < 0.5 { return }
        kbHeight = h
        let js = String(format: "window.__hkKb&&window.__hkKb(%.1f,%.3f)", h, duration)
        wv.evaluateJavaScript(js, completionHandler: nil)
    }

    /// Removes the grey "‹ › Done" bar iOS shows above the keyboard for web text fields,
    /// so the chat input sits right on top of the keyboard like a native messenger.
    private func hideKeyboardAccessoryBar(_ wv: WKWebView) {
        guard let content = wv.scrollView.subviews.first(where: {
            String(describing: type(of: $0)).hasPrefix("WKContent")
        }) else { return }
        let base: AnyClass = type(of: content)
        let name = NSStringFromClass(base) + "_HKNoAccessory"
        var cls: AnyClass? = NSClassFromString(name)
        if cls == nil, let made = objc_allocateClassPair(base, name, 0) {
            let block: @convention(block) (AnyObject) -> UIView? = { _ in nil }
            class_addMethod(made, #selector(getter: UIResponder.inputAccessoryView),
                            imp_implementationWithBlock(block), "@@:")
            objc_registerClassPair(made)
            cls = made
        }
        if let cls = cls { object_setClass(content, cls) }
    }
}

/// WKUserContentController keeps a strong reference to its handlers; this avoids a retain cycle.
private class WeakScriptHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        target?.userContentController(c, didReceive: m)
    }
}
