// « Storage usage and trial limit » — the rule a new file or layer goes through.
import { TRIAL_MAX_STORAGE_BYTES } from './trial-limits'

type Tier = 'TRIAL' | 'FREE' | 'PAID'

// The limit of the Organisation that owns the Operation; null = none.
export function storageLimitFor(tier: Tier | null): number | null {
	return tier === 'TRIAL' ? TRIAL_MAX_STORAGE_BYTES : null
}

export interface StorageRefusal {
	remainingBytes: number
	requestedBytes: number
}

// What a refusal says: the room left and the size asked for. A file that fits exactly passes,
// one byte more is refused. A request that frees space (a refreshed layer that shrank) passes.
export function storageRefusal(input: {
	limitBytes: number | null
	usedBytes: number
	requestedBytes: number
}): StorageRefusal | null {
	if (input.limitBytes === null || input.requestedBytes <= 0) return null
	const remainingBytes = Math.max(0, input.limitBytes - input.usedBytes)
	if (input.requestedBytes <= remainingBytes) return null
	return { remainingBytes, requestedBytes: input.requestedBytes }
}

// Space an Objet de calque takes: its geometry and its attributes, as the server stores them in
// text. The server counts stored rows from their jsonb text (`octet_length(...::text)`), which
// only adds a space after each `:` and `,`: this measure, before insertion, is a hair under it.
export function layerFeatureStorageBytes(feature: {
	geometry: unknown
	properties: Record<string, string>
}): number {
	const encoder = new TextEncoder()
	return (
		encoder.encode(JSON.stringify(feature.geometry)).byteLength +
		encoder.encode(JSON.stringify(feature.properties)).byteLength
	)
}
