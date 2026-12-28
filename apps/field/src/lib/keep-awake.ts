// A screen wake-lock is native-only — Android's `FLAG_KEEP_SCREEN_ON`, iOS's
// `UIApplication.isIdleTimerDisabled` — there is no pure-JS equivalent. This is
// the one place that reads the raw `ReactNativeKCKeepAwake` TurboModule
// backing `@sayem314/react-native-keep-awake`, so the rest of the app (and
// its tests) depends on this typed seam rather than an untyped native import
// directly — the same convention `compass-heading.ts` already applies to
// `react-native-compass-heading`.
//
// Never `import` the package itself: its own `NativeKCKeepAwake` spec
// calls `TurboModuleRegistry.getEnforcing(...)` at require time, which throws
// the instant the native module is missing — a stale Gradle autolinking cache
// survives `gradlew clean` (the same class of bug already hit and fixed for
// RNDeviceInfo, see device-info.ts) — crashing the whole bundle at startup
// with a blank white screen. `TurboModuleRegistry.get` is the non-throwing
// counterpart; reading it ourselves degrades an absent module to a no-op.
import type { TurboModule } from 'react-native'
import { TurboModuleRegistry } from 'react-native'

import { warnOnce } from './warn-once'

interface KeepAwakeSpec extends TurboModule {
	activate(): void
	deactivate(): void
}

const warn = warnOnce('keep-awake')

function readModule(): KeepAwakeSpec | null {
	try {
		const nativeModule = TurboModuleRegistry.get<KeepAwakeSpec>('ReactNativeKCKeepAwake')
		if (!nativeModule) warn('ReactNativeKCKeepAwake native module unavailable')
		return nativeModule
	} catch (error) {
		warn('ReactNativeKCKeepAwake unavailable', error)
		return null
	}
}

export interface KeepAwakeModule {
	activate(): void
	deactivate(): void
}

const KeepAwake: KeepAwakeModule = {
	activate: () => {
		try {
			readModule()?.activate()
		} catch (error) {
			warn('activate failed', error)
		}
	},
	deactivate: () => {
		try {
			readModule()?.deactivate()
		} catch (error) {
			warn('deactivate failed', error)
		}
	},
}
export default KeepAwake
