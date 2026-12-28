import { NativeModules } from 'react-native'

// Read the app version straight from the RNDeviceInfo *native module*
// via React Native's NativeModules registry, instead of importing
// `react-native-device-info`.
//
// Why not the library: its entrypoint pulls in internal/nativeInterface.js,
// whose top-level `if (!RNDeviceInfo) throw ...` runs the moment the module is
// *required* (at evaluation time, not when getVersion()/getBuildNumber() are
// called). A first fix wrapped the require in try/catch — but under the
// New Architecture (Bridgeless), Metro's module loader routes a require-time
// throw through `global.ErrorUtils.reportFatalError` *before* returning to the
// caller, so the try/catch never sees it: the require returns `undefined`, the
// guarded throw has already fired a fatal error, and the app still red-screens
// (exactly the recurrence a field tester hit — the catch only ever logged
// the downstream `Cannot read property 'default' of undefined`, not the real
// error, and couldn't prevent the crash).
//
// Reading NativeModules.RNDeviceInfo directly never evaluates that throwing
// module: an absent native module (autolinking dropped it, or a stale native
// build) is simply `null` on the registry, which we degrade to the '—'
// fallback. The native module (android/.../RNDeviceModule.java `getConstants`)
// exposes `appVersion`/`buildNumber` as constants — surfaced via getConstants()
// on current RN, or as direct properties on older bridges; both are handled.
//
// Kept in its own module (no other ProfileScreen.tsx imports pulled in) so it
// can be unit-tested with only NativeModules mocked, not ProfileScreen's whole
// dependency graph (react-native-background-geolocation and friends).
export function getAppVersionValue(): string {
	try {
		const deviceInfo = NativeModules.RNDeviceInfo as
			| {
					getConstants?: () => { appVersion?: string; buildNumber?: string }
					appVersion?: string
					buildNumber?: string
			  }
			| null
			| undefined
		if (!deviceInfo) return '—'
		const constants =
			typeof deviceInfo.getConstants === 'function' ? deviceInfo.getConstants() : deviceInfo
		const appVersion = constants?.appVersion
		const buildNumber = constants?.buildNumber
		if (!appVersion) return '—'
		return `${appVersion} (${buildNumber})`
	} catch (error) {
		console.warn('[ProfileScreen] DeviceInfo unavailable', error)
		return '—'
	}
}
