import { describe, expect, it } from 'vitest'

import { storageGauge } from './storage-gauge'
import { TRIAL_MAX_STORAGE_BYTES } from './trial-limits'

const MB = 1024 * 1024

describe('storageGauge', () => {
	it('stays normal under 80 %, warns from 80 %, is full at the limit', () => {
		const at = (usedBytes: number) => storageGauge({ usedBytes, limitBytes: 100 }).level
		expect(at(79)).toBe('normal')
		expect(at(80)).toBe('warning')
		expect(at(99)).toBe('warning')
		expect(at(100)).toBe('full')
		expect(at(130)).toBe('full')
	})

	it('estimates the photos left at 0.5 MB each: 6.9 MB left reads « environ 14 photos »', () => {
		const gauge = storageGauge({ usedBytes: 43.1 * MB, limitBytes: TRIAL_MAX_STORAGE_BYTES })
		expect(gauge.remainingBytes / MB).toBeCloseTo(6.9, 5)
		expect(gauge.photosLeft).toBe(14)
		expect(storageGauge({ usedBytes: 0, limitBytes: TRIAL_MAX_STORAGE_BYTES }).photosLeft).toBe(100)
	})

	it('never reads a negative room or a share above 1', () => {
		expect(storageGauge({ usedBytes: 120, limitBytes: 100 })).toMatchObject({
			remainingBytes: 0,
			ratio: 1,
			photosLeft: 0,
		})
	})
})
