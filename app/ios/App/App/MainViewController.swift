import UIKit
import Capacitor

/// Capacitor turns off the WebView bounce by default. We turn the native iOS
/// rubber-band bounce back on: it is the smoothest possible overscroll (120 Hz,
/// handled by UIKit, not JavaScript), both while dragging and after a fast flick.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        webView?.scrollView.bounces = true
        webView?.scrollView.alwaysBounceVertical = true
    }
}
