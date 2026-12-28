import type { DeviceChannel } from '@faufil/domain'
import AsyncStorage from '@react-native-async-storage/async-storage'

// Extended with the push registration (channel + address:
// UnifiedPush endpoint / APNs token) this device last registered with the device registry,
// persisted so logout can deregister it and so `startPush` can tell "still the same
// provider" from "the selected provider changed since last launch" across app restarts.
// The address is only known inside a provider's callbacks (push-notifications.ts), long
// after and outside React; persisting it is the only way `signOut` — a plain function with
// no access to that closure — can name the row to remove. Not a secret (an opaque push
// endpoint, not a credential), so AsyncStorage is fine, same as
// active-operation.ts / last-report.ts.
const STORAGE_KEY = 'faufil-field-device-address'

export interface PushRegistration {
	channel: DeviceChannel
	address: string
}

export async function persistPushRegistration(registration: PushRegistration): Promise<void> {
	await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(registration))
}

export async function loadPushRegistration(): Promise<PushRegistration | null> {
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as Partial<PushRegistration>
		if (typeof parsed.channel !== 'string' || typeof parsed.address !== 'string') return null
		return { channel: parsed.channel as DeviceChannel, address: parsed.address }
	} catch {
		return null
	}
}

export async function clearPushRegistration(): Promise<void> {
	await AsyncStorage.removeItem(STORAGE_KEY)
}
