import { type SupportedLocale, resolveInitialLocale } from '@faufil/i18n'
import { NativeModules } from 'react-native'

// The device's own locale, read off the `I18nManager` native module's
// `localeIdentifier` constant (e.g. `en_US`). `I18nManager` is core to every React
// Native build, so it's never absent the way `RNDeviceInfo` can be (device-info.ts's
// own comment explains that one's red-screen risk) — read off `NativeModules` directly
// anyway, same registry-read shape as device-info.ts, so a test can swap it out the
// same way.
//
// Resolution order: stored preference → device locale if it's one Faufil
// ships → French. `language.ts`'s `loadStoredLanguage` calls this only once there is
// no stored preference, and again from its own `catch` branch — so a throw here must
// degrade to French rather than propagate.
export function resolveDeviceLanguage(): SupportedLocale {
	try {
		const i18nManager = NativeModules.I18nManager as
			| { getConstants?: () => { localeIdentifier?: string } }
			| null
			| undefined
		const localeIdentifier = i18nManager?.getConstants?.().localeIdentifier
		return resolveInitialLocale([localeIdentifier])
	} catch {
		return 'fr'
	}
}
