import UIKit
import UserNotifications
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        // same navy as the launch screen and the page, so there is no black gap while the page loads
        window?.backgroundColor = UIColor(red: 0x1a/255.0, green: 0x20/255.0, blue: 0x52/255.0, alpha: 1)
        window?.rootViewController = MainViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    /// The app is on screen: the notifications it already showed are read, so take them off the lock screen /
    /// Notification Center (opening one by tapping it left it, and the others, sitting there) and clear the badge.
    func sceneDidBecomeActive(_ scene: UIScene) {
        let nc = UNUserNotificationCenter.current()
        nc.removeAllDeliveredNotifications()
        if #available(iOS 16.0, *) { nc.setBadgeCount(0) } else { UIApplication.shared.applicationIconBadgeNumber = 0 }
        // photos/videos shared to حكايتنا from the share sheet (HKShare extension → HKShareIn.swift)
        HKShareIn.shared.check()
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        if URLContexts.contains(where: { $0.url.scheme == "hikayatna" }) { HKShareIn.shared.check(); return }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
