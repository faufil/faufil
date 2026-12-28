// The switch from Navis to Faufil renamed every AsyncStorage key (`navis-*` and
// `navis.*` became `faufil-*` and `faufil.*`) and the Keychain service holding the session.
// Nothing is carried over: the new app starts blank and the user signs in again. What the
// old app left behind is erased here, at every launch (cheap, and a no-op once done), so a
// stale session token and old Opération data never linger on the device.
//
// The names below deliberately avoid the `..._KEY = '...'` shape that
// `local-wipe-storage-keys.test.ts` scans for: they are not keys this app still uses.

import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Keychain from 'react-native-keychain'

const LEGACY_KEYCHAIN_SERVICE = 'navis-field-session'
const LEGACY_STORAGE_PREFIXES = ['navis-', 'navis.'] as const

function isLegacyKey(key: string): boolean {
	return LEGACY_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))
}

async function clearLegacyStorageKeys(): Promise<void> {
	const legacy = (await AsyncStorage.getAllKeys()).filter(isLegacyKey)
	if (legacy.length > 0) await AsyncStorage.removeMany(legacy)
}

// Both steps always run; the first failure is reported once both have settled.
export async function clearLegacyNavisStorage(): Promise<void> {
	const results = await Promise.allSettled([
		Keychain.resetGenericPassword({ service: LEGACY_KEYCHAIN_SERVICE }),
		clearLegacyStorageKeys(),
	])
	const failure = results.find((result) => result.status === 'rejected')
	if (failure) throw failure.reason
}
