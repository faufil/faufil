// One plain-AsyncStorage flag per device per disclosure kind, acknowledged
// once before the OS permission prompt for that kind ever fires. Generalized from the
// position-only module (originally `location-disclosure.ts`) so the
// notifications disclosure can reuse the exact same acknowledge/persist shape instead of
// a second, duplicated module — same plain-AsyncStorage precedent as
// map-preferences.ts/active-operation.ts (no secret involved, so no need for Keychain).
import AsyncStorage from '@react-native-async-storage/async-storage'

export type DisclosureKind = 'location' | 'notifications'

// Individual `..._KEY = '...'` declarations (not inlined in the Record below) so
// `local-wipe-storage-keys.test.ts`'s source scan — which looks for exactly this shape —
// keeps seeing both keys. `LOCATION_DISCLOSURE_STORAGE_KEY` is the exact pre-existing
// key, unchanged — a device that already acknowledged the position disclosure
// before this module generalized to `notifications` must never see it again.
const LOCATION_DISCLOSURE_STORAGE_KEY = 'faufil-field-location-disclosure-acknowledged'
const NOTIFICATIONS_DISCLOSURE_STORAGE_KEY = 'faufil-field-notifications-disclosure-acknowledged'

const STORAGE_KEYS: Record<DisclosureKind, string> = {
	location: LOCATION_DISCLOSURE_STORAGE_KEY,
	notifications: NOTIFICATIONS_DISCLOSURE_STORAGE_KEY,
}

export async function loadDisclosureAcknowledged(kind: DisclosureKind): Promise<boolean> {
	try {
		return (await AsyncStorage.getItem(STORAGE_KEYS[kind])) === 'true'
	} catch {
		return false
	}
}

export async function persistDisclosureAcknowledged(kind: DisclosureKind): Promise<void> {
	await AsyncStorage.setItem(STORAGE_KEYS[kind], 'true')
}
