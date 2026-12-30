/**
 * @format
 */

import { AppRegistry } from 'react-native'
import BackgroundGeolocation from 'react-native-background-geolocation'
import App from './App'
import { name as appName } from './app.json'
import { headlessTask } from './src/lib/headless-task'
import { withInterfaceMountLog } from './src/lib/interface-mount-log'
import { withSdkReattach } from './src/lib/location/interface-reattach'
import { resumeLinkedBeacon } from './src/lib/meshcore/beacon-link'
import { initMonitoring, wrapRoot } from './src/lib/monitoring'
import { notificationProvider } from './src/lib/notifications'
import { registerFcmBackgroundHandler } from './src/lib/notifications/fcm'
import { handleNotificationPress } from './src/lib/notifications/notification-press'

// First thing at startup — installs Sentry's native crash handler as early as
// possible so a later native termination (e.g. `std::bad_alloc`) is captured and
// uploaded on next launch. No-op until a DSN is set (monitoring.ts).
initMonitoring()

// Must be registered here, outside any component tree: Android can
// invoke this while the JS app isn't mounted at all (notification tapped from
// the tray with the app backgrounded). Android requires a registered handler;
// the "open the Messages tab" navigation happens once the app is back in the
// foreground, via useNotificationNavigation.ts's own onNotificationPress/
// wasLaunchedByNotification handling. What is taken here is a button: « Tout va bien » and
// the buttons that open the app are kept until their screen is up (a « Tout va bien »
// already seen by the screen it opened is dropped), « Accepter » and « Répondre » are sent
// from here.
notificationProvider.registerBackgroundHandler(handleNotificationPress)
// The same two pressed with the app open: no screen takes them.
notificationProvider.onNotificationPress((data) => {
	if (data?.action === 'accept' || data?.action === 'reply') void handleNotificationPress(data)
})

// Same "outside any component tree" requirement as above: this is
// exactly what fires a `location`/`heartbeat` event through to
// headlessTask.ts when the OS has restarted the JS process after killing it
// (app.stopOnTerminate: false + app.enableHeadless: true,
// transistorsoft-provider.ts) — without it, the native side keeps capturing
// positions (the foreground service notification stays visible) but nothing
// ever reports them to the server again until the app is manually reopened.
BackgroundGeolocation.registerHeadlessTask(headlessTask)

// Same requirement again: an FCM message reaching a closed or backgrounded app wakes
// a headless JS context that only finds this handler if it was registered at startup.
registerFcmBackgroundHandler()

// A MeshCore beacon linked from the trial screen. At startup, so that iOS, relaunching the
// app for the beacon, finds its Bluetooth manager. Does nothing on a phone that never linked one.
void resumeLinkedBeacon()

AppRegistry.registerComponent(appName, () => wrapRoot(withInterfaceMountLog(withSdkReattach(App))))
