/**
 * @format
 */

import { AppRegistry } from 'react-native'
import BackgroundGeolocation from 'react-native-background-geolocation'
import App from './App'
import { name as appName } from './app.json'
import { headlessTask } from './src/lib/headless-task'
import { initMonitoring, wrapRoot } from './src/lib/monitoring'
import { notificationProvider } from './src/lib/notifications'
import { registerFcmBackgroundHandler } from './src/lib/notifications/fcm'
import { keepSoloAnswer } from './src/lib/solo-answer'

// First thing at startup — installs Sentry's native crash handler as early as
// possible so a later native termination (e.g. `std::bad_alloc`) is captured and
// uploaded on next launch. No-op until a DSN is set (monitoring.ts).
initMonitoring()

// Must be registered here, outside any component tree: Android can
// invoke this while the JS app isn't mounted at all (notification tapped from
// the tray with the app backgrounded). Android requires a registered handler;
// the "open the Messages tab" navigation happens once the app is back in the
// foreground, via useNotificationNavigation.ts's own onNotificationPress/
// wasLaunchedByNotification handling. The one thing taken here is the
// Sortie's « Tout va bien » button, kept until the Sortie is on screen.
notificationProvider.registerBackgroundHandler(keepSoloAnswer)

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

AppRegistry.registerComponent(appName, () => wrapRoot(App))
