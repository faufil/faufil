import UIKit
import UserNotifications
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider

@main
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ReactNativeDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = RCTReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    window = UIWindow(frame: UIScreen.main.bounds)

    factory.startReactNative(
      withModuleName: "NavisField",
      in: window,
      launchOptions: launchOptions
    )

    // Set before react-native-notify-kit installs its own delegate (on
    // UIApplicationDidFinishLaunchingNotification, after this returns): it keeps this one as
    // the original and hands it the notifications it did not create, i.e. remote pushes.
    UNUserNotificationCenter.current().delegate = self

    return true
  }

  // Forwards a tapped `faufil://verify?token=...` link to RN's `Linking`
  // module (src/hooks/useMagicLinkDeepLink.ts's `url` event) when the app is
  // already running (backgrounded or foregrounded). Without this, only the
  // cold-start case works (`getInitialURL` reads `launchOptions` above) —
  // Info.plist's CFBundleURLTypes registers the scheme but doesn't wire the
  // running-app case by itself.
  func application(
    _ app: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any] = [:]
  ) -> Bool {
    return RCTLinkingManager.application(app, open: url, options: options)
  }

  // The same relay, for Universal Links.
  //
  // The method above only ever sees the custom `faufil://` scheme. What the join QR code
  // and the magic-link email actually encode are `https://field.faufil.org/join` and
  // `/verify`, and iOS delivers those as an `NSUserActivity`
  // through this method — not as a URL open. Without it, nothing reaches React Native's
  // `Linking` module while the app is already running, so `useOperationJoinLinkDeepLink`
  // and `useMagicLinkDeepLink` never receive their `url` event and the tap does nothing.
  //
  // Cold start worked all along, which is what made this confusing: RN's `Linking` reads
  // the activity out of `launchOptions` in `didFinishLaunchingWithOptions` above. That is
  // exactly why killing the app "fixed" the link — and why the nominal onboarding path
  // (scan the poster, receive the mail, tap the link) never worked first time: the app is
  // open by construction between those two steps.
  func application(
    _ application: UIApplication,
    continue userActivity: NSUserActivity,
    restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void
  ) -> Bool {
    return RCTLinkingManager.application(
      application,
      continue: userActivity,
      restorationHandler: restorationHandler
    )
  }

  // iOS answers `registerForRemoteNotifications` (asked by NavisApns.m) here only.
  // Posted as an NSNotification for NavisApns.m, which hands the token to JavaScript.
  func application(
    _ application: UIApplication,
    didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
  ) {
    let token = deviceToken.map { String(format: "%02x", $0) }.joined()
    NotificationCenter.default.post(
      name: Notification.Name("NavisApnsDidRegister"),
      object: nil,
      userInfo: ["token": token]
    )
  }

  func application(
    _ application: UIApplication,
    didFailToRegisterForRemoteNotificationsWithError error: Error
  ) {
    NotificationCenter.default.post(
      name: Notification.Name("NavisApnsDidFail"),
      object: nil,
      userInfo: ["message": error.localizedDescription]
    )
  }

  // A push arriving while the app is in the foreground. NavisApns.m takes it when
  // JavaScript listens (the payload goes through `startPush`, which skips an event the app
  // already showed and the tab being looked at, as on Android) and marks the claim; otherwise
  // iOS shows it as usual. A tap is not handled here: notify-kit turns it into its press event.
  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    let claim = NSMutableDictionary()
    NotificationCenter.default.post(
      name: Notification.Name("NavisApnsForegroundPush"),
      object: claim,
      userInfo: notification.request.content.userInfo
    )
    completionHandler(claim["taken"] != nil ? [] : [.banner, .list, .sound, .badge])
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func sourceURL(for bridge: RCTBridge) -> URL? {
    self.bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
