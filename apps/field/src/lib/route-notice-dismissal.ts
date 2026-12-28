import AsyncStorage from '@react-native-async-storage/async-storage'

// Once dismissed, the map's "itinéraires = suggestion" notice never
// reappears on this device again (not per-session, not per-route) — same
// plain-AsyncStorage precedent as language.ts/server-profile.ts (no secret
// involved, so no need for Keychain).

const STORAGE_KEY = 'faufil-field-route-notice-dismissed'

export async function loadRouteNoticeDismissed(): Promise<boolean> {
	try {
		return (await AsyncStorage.getItem(STORAGE_KEY)) === 'true'
	} catch {
		return false
	}
}

export async function dismissRouteNotice(): Promise<void> {
	await AsyncStorage.setItem(STORAGE_KEY, 'true')
}
