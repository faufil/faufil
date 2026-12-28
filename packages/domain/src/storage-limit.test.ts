import { describe, expect, it } from 'vitest'

import { layerFeatureStorageBytes, storageLimitFor, storageRefusal } from './storage-limit'
import { TRIAL_MAX_STORAGE_BYTES } from './trial-limits'

describe('storageLimitFor', () => {
	it('limits a trial to 50 MB of 1024 × 1024 bytes, and no other tier', () => {
		expect(TRIAL_MAX_STORAGE_BYTES).toBe(50 * 1024 * 1024)
		expect(storageLimitFor('TRIAL')).toBe(TRIAL_MAX_STORAGE_BYTES)
		expect(storageLimitFor('FREE')).toBeNull()
		expect(storageLimitFor('PAID')).toBeNull()
		expect(storageLimitFor(null)).toBeNull()
	})
})

describe('storageRefusal', () => {
	const limitBytes = 1000

	it('lets through a file that fits exactly, and refuses one byte more', () => {
		expect(storageRefusal({ limitBytes, usedBytes: 600, requestedBytes: 400 })).toBeNull()
		expect(storageRefusal({ limitBytes, usedBytes: 600, requestedBytes: 401 })).toEqual({
			remainingBytes: 400,
			requestedBytes: 401,
		})
	})

	it('never refuses without a limit', () => {
		expect(storageRefusal({ limitBytes: null, usedBytes: 10 ** 12, requestedBytes: 1 })).toBeNull()
	})

	it('lets a request that frees space through, even over the limit', () => {
		expect(storageRefusal({ limitBytes, usedBytes: 1200, requestedBytes: -50 })).toBeNull()
	})

	it('says zero is left when the usage is already past the limit', () => {
		expect(storageRefusal({ limitBytes, usedBytes: 1200, requestedBytes: 1 })).toEqual({
			remainingBytes: 0,
			requestedBytes: 1,
		})
	})
})

describe('layerFeatureStorageBytes', () => {
	it('counts the geometry and the attributes in UTF-8', () => {
		const geometry = { type: 'Point', coordinates: [2, 48] }
		expect(layerFeatureStorageBytes({ geometry, properties: { nom: 'é' } })).toBe(
			JSON.stringify(geometry).length + '{"nom":"é"}'.length + 1,
		)
	})
})
