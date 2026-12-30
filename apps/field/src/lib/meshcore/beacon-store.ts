// The phone's beacon, kept across launches and wiped with the local data: which one, what it
// had before Faufil wrote to it, and what was last read from it. The channel key is not here.
import AsyncStorage from '@react-native-async-storage/async-storage'

import type { SavedBeaconSettings } from '@faufil/meshcore'

export const BEACON_STORAGE_KEY = 'faufil-field-beacon'
// Left by the Bluetooth trial on the phones that ran it.
const TRIAL_STORAGE_KEY = 'faufil-field-meshcore-trial'
const TRIAL_LOG_STORAGE_KEY = 'faufil-field-meshcore-trial-log'

export async function dropTrialStorage(): Promise<void> {
	for (const key of [TRIAL_STORAGE_KEY, TRIAL_LOG_STORAGE_KEY])
		await AsyncStorage.removeItem(key).catch(() => undefined)
}

export interface StoredBeacon {
	beaconId?: string
	name?: string
	// Last reading, shown while the beacon is out of reach.
	checkedAt?: number
	batteryPercent?: number | null
	ready?: boolean
	disconnectedAt?: number | null
	// Keyed by beacon: another beacon linked after « Retirer » must never see these.
	saved?: Record<string, SavedBeaconSettings>
}

// Uint8Array goes through JSON as a plain array of numbers.
function revive(saved: SavedBeaconSettings): SavedBeaconSettings {
	const bytes = (value: unknown) => Uint8Array.from(value as number[])
	return {
		...saved,
		channel: saved.channel ? { ...saved.channel, secret: bytes(saved.channel.secret) } : null,
		defaultScope: saved.defaultScope
			? { ...saved.defaultScope, key: bytes(saved.defaultScope.key) }
			: null,
	}
}

export async function readStoredBeacon(): Promise<StoredBeacon> {
	const raw = await AsyncStorage.getItem(BEACON_STORAGE_KEY).catch(() => null)
	if (!raw) return {}
	try {
		const stored = JSON.parse(raw) as StoredBeacon
		const saved = Object.entries(stored.saved ?? {}).map(([id, s]) => [id, revive(s)] as const)
		return { ...stored, saved: Object.fromEntries(saved) }
	} catch {
		return {}
	}
}

// One write after the other, each reading the last: two patches never undo each other.
let writing: Promise<void> = Promise.resolve()

function updateStoredBeacon(change: (stored: StoredBeacon) => StoredBeacon): Promise<void> {
	const run = writing.then(async () => {
		const next = change(await readStoredBeacon())
		const json = JSON.stringify(next, (_k, v) => (v instanceof Uint8Array ? Array.from(v) : v))
		await AsyncStorage.setItem(BEACON_STORAGE_KEY, json)
	})
	writing = run.catch(() => undefined)
	return run
}

export function writeStoredBeacon(patch: Partial<StoredBeacon>): Promise<void> {
	return updateStoredBeacon((stored) => ({ ...stored, ...patch }))
}

export async function readSavedSettings(
	beaconId: string | null,
): Promise<SavedBeaconSettings | undefined> {
	return beaconId ? (await readStoredBeacon()).saved?.[beaconId] : undefined
}

export function writeSavedSettings(
	beaconId: string,
	saved: SavedBeaconSettings | undefined,
): Promise<void> {
	return updateStoredBeacon((stored) => {
		const { [beaconId]: _old, ...others } = stored.saved ?? {}
		return { ...stored, saved: saved ? { ...others, [beaconId]: saved } : others }
	})
}
