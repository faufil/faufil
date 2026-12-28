import { describe, expect, it } from 'vitest'

import {
	formatTrailWindowLabel,
	loadLastViewedFraming,
	loadMapStyleId,
	loadShowAssetLabels,
	loadShowPoiLabels,
	loadTrailSmoothingStepMinutes,
	loadTrailWindowMinutes,
	persistLastViewedFraming,
	persistMapStyleId,
	persistShowAssetLabels,
	persistShowPoiLabels,
	persistTrailSmoothingStepMinutes,
	persistTrailWindowMinutes,
} from './map-preferences'

function createMemoryStorage() {
	const store = new Map<string, string>()
	return {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			store.set(key, value)
		},
	}
}

describe('map style persistence', () => {
	// With and without an instance style: default-map-style.test.ts.
	it('defaults to positron when nothing has been stored yet', () => {
		expect(loadMapStyleId(createMemoryStorage(), undefined)).toBe('positron')
	})

	it('persists and reloads a chosen style', () => {
		const storage = createMemoryStorage()
		persistMapStyleId(storage, 'satellite')
		expect(loadMapStyleId(storage)).toBe('satellite')
	})

	it('falls back to the default for an unrecognized stored value', () => {
		const storage = createMemoryStorage()
		storage.setItem('faufil-map-style', 'not-a-real-style')
		expect(loadMapStyleId(storage, undefined)).toBe('positron')
	})
})

describe('asset name label toggle persistence', () => {
	it('defaults to shown when nothing has been stored yet', () => {
		expect(loadShowAssetLabels(createMemoryStorage())).toBe(true)
	})

	it('persists false once explicitly turned off', () => {
		const storage = createMemoryStorage()
		persistShowAssetLabels(storage, false)
		expect(loadShowAssetLabels(storage)).toBe(false)
	})

	it('persists true again once turned back on', () => {
		const storage = createMemoryStorage()
		persistShowAssetLabels(storage, false)
		persistShowAssetLabels(storage, true)
		expect(loadShowAssetLabels(storage)).toBe(true)
	})
})

describe('POI name label toggle persistence', () => {
	it('defaults to shown when nothing has been stored yet', () => {
		expect(loadShowPoiLabels(createMemoryStorage())).toBe(true)
	})

	it('persists false once explicitly turned off', () => {
		const storage = createMemoryStorage()
		persistShowPoiLabels(storage, false)
		expect(loadShowPoiLabels(storage)).toBe(false)
	})

	it('is independent from the asset label toggle', () => {
		const storage = createMemoryStorage()
		persistShowAssetLabels(storage, false)
		expect(loadShowPoiLabels(storage)).toBe(true)
	})
})

describe('trail smoothing persistence', () => {
	// A device that has never touched the setting gets
	// "Aucun" (0) so the window-derived floor in sampleTrailHistory produces a
	// dense trail; a device that already stored an explicit value (including
	// the old 5 min default) keeps it untouched.
	it('defaults to 0 ("Aucun") when nothing has been stored yet', () => {
		expect(loadTrailSmoothingStepMinutes(createMemoryStorage())).toBe(0)
	})

	it('keeps a previously stored value untouched, including the old 5 min default', () => {
		const storage = createMemoryStorage()
		storage.setItem('faufil-map-trail-smoothing', '5')
		expect(loadTrailSmoothingStepMinutes(storage)).toBe(5)
	})

	it('persists and reloads a chosen step, including the fractional 30s option', () => {
		const storage = createMemoryStorage()
		persistTrailSmoothingStepMinutes(storage, 0.5)
		expect(loadTrailSmoothingStepMinutes(storage)).toBe(0.5)
	})

	it('persists the "Aucun" option as 0', () => {
		const storage = createMemoryStorage()
		persistTrailSmoothingStepMinutes(storage, 0)
		expect(loadTrailSmoothingStepMinutes(storage)).toBe(0)
	})

	it('falls back to the 0 ("Aucun") default for an unrecognized stored value', () => {
		const storage = createMemoryStorage()
		storage.setItem('faufil-map-trail-smoothing', 'not-a-number')
		expect(loadTrailSmoothingStepMinutes(storage)).toBe(0)
	})

	it('falls back to the 0 ("Aucun") default for a stored value outside the curated set', () => {
		const storage = createMemoryStorage()
		storage.setItem('faufil-map-trail-smoothing', '42')
		expect(loadTrailSmoothingStepMinutes(storage)).toBe(0)
	})
})

describe('trail window persistence', () => {
	it('defaults to 120 minutes (2h) when nothing has been stored yet', () => {
		expect(loadTrailWindowMinutes(createMemoryStorage())).toBe(120)
	})

	it('persists and reloads a chosen window, including the sub-hour options', () => {
		const storage = createMemoryStorage()
		persistTrailWindowMinutes(storage, 5)
		expect(loadTrailWindowMinutes(storage)).toBe(5)
	})

	it('persists a curated long window (24h)', () => {
		const storage = createMemoryStorage()
		persistTrailWindowMinutes(storage, 1440)
		expect(loadTrailWindowMinutes(storage)).toBe(1440)
	})

	it('falls back to the 120 minute default for an unrecognized stored value', () => {
		const storage = createMemoryStorage()
		storage.setItem('faufil-map-trail-window', 'not-a-number')
		expect(loadTrailWindowMinutes(storage)).toBe(120)
	})

	it('falls back to the 120 minute default for a stored value outside the curated set', () => {
		const storage = createMemoryStorage()
		storage.setItem('faufil-map-trail-window', '3')
		expect(loadTrailWindowMinutes(storage)).toBe(120)
	})
})

describe('last-viewed framing persistence', () => {
	it('is absent when nothing has been stored yet for this Opération', () => {
		expect(loadLastViewedFraming(createMemoryStorage(), 'op-1')).toBeNull()
	})

	it('persists and reloads a framing for a given Opération', () => {
		const storage = createMemoryStorage()
		persistLastViewedFraming(storage, 'op-1', { lat: 43.6, lon: 1.44, zoom: 12 })
		expect(loadLastViewedFraming(storage, 'op-1')).toEqual({ lat: 43.6, lon: 1.44, zoom: 12 })
	})

	it('keeps each Opération’s framing independent', () => {
		const storage = createMemoryStorage()
		persistLastViewedFraming(storage, 'op-1', { lat: 43.6, lon: 1.44, zoom: 12 })
		persistLastViewedFraming(storage, 'op-2', { lat: 45.75, lon: 4.85, zoom: 9 })
		expect(loadLastViewedFraming(storage, 'op-1')).toEqual({ lat: 43.6, lon: 1.44, zoom: 12 })
		expect(loadLastViewedFraming(storage, 'op-2')).toEqual({ lat: 45.75, lon: 4.85, zoom: 9 })
	})

	it('treats a corrupted stored value as absent rather than throwing', () => {
		const storage = createMemoryStorage()
		storage.setItem('faufil-map-last-viewed-v2-op-1', 'not-json')
		expect(loadLastViewedFraming(storage, 'op-1')).toBeNull()
	})
})

describe('formatTrailWindowLabel', () => {
	it('formats sub-hour windows in minutes', () => {
		expect(formatTrailWindowLabel(5)).toBe('5 min')
		expect(formatTrailWindowLabel(15)).toBe('15 min')
		expect(formatTrailWindowLabel(30)).toBe('30 min')
	})

	it('formats hour-or-longer windows in hours', () => {
		expect(formatTrailWindowLabel(60)).toBe('1 h')
		expect(formatTrailWindowLabel(120)).toBe('2 h')
		expect(formatTrailWindowLabel(360)).toBe('6 h')
		expect(formatTrailWindowLabel(1440)).toBe('24 h')
	})
})
