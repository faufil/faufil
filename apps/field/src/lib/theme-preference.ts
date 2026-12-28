import AsyncStorage from '@react-native-async-storage/async-storage'

import type { ColorScheme } from '../theme/tokens'

// The « Thème » setting of « Plus », kept on the device like the language
// (no secret involved) and spared by a sign-out wipe (local-wipe-storage-keys.ts).

export type ThemePreference = 'system' | 'light' | 'dark'

export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'system'

const THEME_STORAGE_KEY = 'faufil-field-theme'

function isThemePreference(value: unknown): value is ThemePreference {
	return value === 'system' || value === 'light' || value === 'dark'
}

export async function loadStoredThemePreference(): Promise<ThemePreference> {
	try {
		const raw = await AsyncStorage.getItem(THEME_STORAGE_KEY)
		return isThemePreference(raw) ? raw : DEFAULT_THEME_PREFERENCE
	} catch {
		return DEFAULT_THEME_PREFERENCE
	}
}

export async function persistThemePreference(preference: ThemePreference): Promise<void> {
	await AsyncStorage.setItem(THEME_STORAGE_KEY, preference)
}

/** The scheme the app draws in: the choice, or the phone's when it is « Système ». */
export function resolveColorScheme(
	preference: ThemePreference,
	systemScheme: string | null | undefined,
): ColorScheme {
	if (preference !== 'system') return preference
	return systemScheme === 'dark' ? 'dark' : 'light'
}

/** What `Appearance.setColorScheme` takes, so keyboards and native dialogs follow. */
export function nativeColorScheme(preference: ThemePreference): 'light' | 'dark' | 'unspecified' {
	return preference === 'system' ? 'unspecified' : preference
}
