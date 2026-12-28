import AsyncStorage from '@react-native-async-storage/async-storage'
import { resolveDeviceLanguage } from './device-language'

// Persisted UI language for the Field App — separate concern from
// `server-profile.ts`'s server selection, but the same rationale: no secret involved, so plain
// AsyncStorage is fine (the session token stays Keychain-only, src/lib/auth-client.ts). Read by
// App.tsx before/while constructing the i18n instance, written by LanguagePicker
// whenever the user switches language from either of its two call sites (LoginScreen header,
// ProfileScreen card).

export type Language = 'fr' | 'en'

// The true last-resort fallback, used only by field-bootstrap.ts's timeout guard
// for a storage read that never settles at all — a case `loadStoredLanguage`
// below can't itself resolve since it never gets to run its own fallback logic.
export const DEFAULT_LANGUAGE: Language = 'fr'

const STORAGE_KEY = 'faufil-field-language'

function isLanguage(value: unknown): value is Language {
	return value === 'fr' || value === 'en'
}

export async function loadStoredLanguage(): Promise<Language> {
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		return isLanguage(raw) ? raw : resolveDeviceLanguage()
	} catch {
		return resolveDeviceLanguage()
	}
}

export async function persistLanguage(language: Language): Promise<void> {
	await AsyncStorage.setItem(STORAGE_KEY, language)
}
