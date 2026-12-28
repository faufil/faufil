// How a storage gauge reads against a limit (the trial's 50 MB): normal, then a
// warning from `STORAGE_WARNING_RATIO`, then full. Shared by the Consommation page and the
// instance's view of an Organisation.
import { STORAGE_WARNING_RATIO } from './trial-limits'

// The size of one photo in the « environ 14 photos » estimate.
export const PHOTO_ESTIMATE_BYTES = 0.5 * 1024 * 1024

export type StorageGaugeLevel = 'normal' | 'warning' | 'full'

export interface StorageGauge {
	level: StorageGaugeLevel
	// Share of the limit used, between 0 and 1.
	ratio: number
	remainingBytes: number
	photosLeft: number
}

export function storageGauge(input: { usedBytes: number; limitBytes: number }): StorageGauge {
	const remainingBytes = Math.max(0, input.limitBytes - input.usedBytes)
	const ratio = Math.min(1, input.usedBytes / input.limitBytes)
	const level: StorageGaugeLevel =
		remainingBytes === 0 ? 'full' : ratio >= STORAGE_WARNING_RATIO ? 'warning' : 'normal'
	return {
		level,
		ratio,
		remainingBytes,
		photosLeft: Math.round(remainingBytes / PHOTO_ESTIMATE_BYTES),
	}
}
