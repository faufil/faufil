import { describe, expect, it } from 'vitest'

import { hasNothingToFrame } from './nothing-to-frame'

const PERIMETER = { west: 2, south: 48, east: 3, north: 49 }

describe('hasNothingToFrame', () => {
	it('is true with no Périmètre, no position and no placed POI', () => {
		expect(hasNothingToFrame({ perimeter: null, positions: [], pois: [] })).toBe(true)
		expect(
			hasNothingToFrame({ perimeter: null, positions: [], pois: [{ lat: null, lon: null }] }),
		).toBe(true)
	})

	it('is false once a Périmètre, a position or a placed POI exists', () => {
		expect(hasNothingToFrame({ perimeter: PERIMETER, positions: [], pois: [] })).toBe(false)
		expect(hasNothingToFrame({ perimeter: null, positions: [{}], pois: [] })).toBe(false)
		expect(hasNothingToFrame({ perimeter: null, positions: [], pois: [{ lat: 45, lon: 5 }] })).toBe(
			false,
		)
	})

	it('is false while the lists are still loading', () => {
		expect(hasNothingToFrame({ perimeter: null, positions: undefined, pois: [] })).toBe(false)
		expect(hasNothingToFrame({ perimeter: null, positions: [], pois: undefined })).toBe(false)
	})
})
