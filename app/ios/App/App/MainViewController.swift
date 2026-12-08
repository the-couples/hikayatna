import UIKit
import WebKit
import Capacitor

/// Capacitor turns off the WebView bounce by default. We turn the native iOS
/// rubber-band bounce back on: it is the smoothest possible overscroll (120 Hz,
/// handled by UIKit, not JavaScript), both while dragging and after a fast flick.
/// Horizontal bounce stays off. SceneDelegate must create this class.
class MainViewController: CAPBridgeViewController {
    private func enableBounce() {
        guard let sv = webView?.scrollView else { return }
        if #available(iOS 17.4, *) {
            if !sv.bouncesVertically { sv.bouncesVertically = true }
            if sv.bouncesHorizontally { sv.bouncesHorizontally = false }
        } else if !sv.bounces {
            sv.bounces = true
        }
        if !sv.alwaysBounceVertical { sv.alwaysBounceVertical = true }
        if sv.alwaysBounceHorizontal { sv.alwaysBounceHorizontal = false }
    }

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        enableBounce()
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        enableBounce()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        enableBounce()
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in
            self?.enableBounce()
            if let sv = self?.webView?.scrollView { if #available(iOS 17.4, *) { NSLog("HKBOUNCE late b=%d v=%d h=%d ios=%@", sv.bounces ? 1 : 0, sv.bouncesVertically ? 1 : 0, sv.bouncesHorizontally ? 1 : 0, UIDevice.current.systemVersion) } else { NSLog("HKBOUNCE late old b=%d", sv.bounces ? 1 : 0) } }
        }
    }
}
