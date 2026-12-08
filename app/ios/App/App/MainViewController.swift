import UIKit
import Capacitor

/// Root view controller (created by SceneDelegate).
/// The page itself scrolls inside a web container (#hkscr), which gets the
/// native iOS rubber-band bounce on its own, so the outer WebView must NOT
/// bounce: that keeps the bottom navigation bar perfectly fixed.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        webView?.scrollView.bounces = false
        webView?.scrollView.alwaysBounceVertical = false
    }
}
