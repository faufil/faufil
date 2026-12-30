// The radio settings of the two networks an Opération can use, and what
// changes when a beacon moves to one of them.
import type { RadioSettings } from './protocol'

export type NetworkKind = 'team' | 'public'

export interface Network {
	// All five settings are written: two beacons set differently do not hear each other.
	radio: RadioSettings
	// Flood scope (« région ») every packet carries, or null when the network has none.
	region: string | null
}

export const NETWORKS: Record<NetworkKind, Network> = {
	// « Entre nos balises »: every beacon relays, on a frequency where the firmware lets a phone's
	// beacon relay (isValidClientRepeatFreq in MyMesh.cpp). Bandwidth, spreading factor and coding
	// rate are written too, so beacons that left the factory set differently end up on one setting.
	team: {
		radio: {
			frequencyKhz: 869_495,
			bandwidthHz: 62_500,
			spreadingFactor: 8,
			codingRate: 8,
			relay: true,
		},
		region: null,
	},
	// « Réseau public »: the public relays carry our private channel without reading it, so our
	// beacons do not relay each other. Settings of the French public network (gaulix.fr).
	public: {
		radio: {
			frequencyKhz: 869_618,
			bandwidthHz: 62_500,
			spreadingFactor: 8,
			codingRate: 8,
			relay: false,
		},
		region: 'fr',
	},
}

// A region's key: the first 16 bytes of SHA-256 of its name with a leading '#' (RegionMap.cpp of
// MeshCore). Written out because the phone has no SHA-256; radio.test.ts recomputes it.
export const REGION_KEYS: Record<string, Uint8Array> = {
	fr: Uint8Array.from([
		0xe3, 0x1f, 0x97, 0xb9, 0x8d, 0x8a, 0xc1, 0x06, 0x49, 0xb6, 0x82, 0x2b, 0xf9, 0x6d, 0x9b, 0x09,
	]),
}

export function regionKey(region: string | null): Uint8Array | null {
	if (region === null) return null
	const key = REGION_KEYS[region]
	if (!key) throw new RangeError(`unknown region ${region}`)
	return key
}

export function radioFor(network: NetworkKind): RadioSettings {
	return { ...NETWORKS[network].radio }
}

export type RadioChange = {
	[K in keyof RadioSettings]: { setting: K; from: RadioSettings[K]; to: RadioSettings[K] }
}[keyof RadioSettings]

const SETTINGS: readonly (keyof RadioSettings)[] = [
	'frequencyKhz',
	'bandwidthHz',
	'spreadingFactor',
	'codingRate',
	'relay',
]

// What « Préparer l'essai » changes on the beacon, in a fixed order. Empty: nothing to write.
export function compareRadio(current: RadioSettings, target: RadioSettings): RadioChange[] {
	return SETTINGS.filter((s) => current[s] !== target[s]).map(
		(setting) => ({ setting, from: current[setting], to: target[setting] }) as RadioChange,
	)
}
