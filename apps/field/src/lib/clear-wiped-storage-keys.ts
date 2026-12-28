import AsyncStorage from '@react-native-async-storage/async-storage'

import { WIPED_STORAGE_KEYS } from './local-wipe-storage-keys'

// The `clearStorageKeys` step `wipe-local-data.ts` orchestrates. Split into its
// own tiny module rather than inlined at the call site, same reason `clearFieldSessionCache`
// (auth-client.ts) and `clearPersistedQueryCache` (query-persistence.ts) each get their
// own named export: one obvious thing to call from every wipe path, not a bespoke
// `removeMany` at each of them. `removeItem`/`removeMany` on a missing key is a no-op, so
// this is safe to call unconditionally, on a device that never wrote half these keys.
export async function clearWipedStorageKeys(): Promise<void> {
	await AsyncStorage.removeMany([...WIPED_STORAGE_KEYS])
}
