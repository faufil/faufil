import { describe, expect, it } from 'vitest'

import { groupBoundingBox } from './poi-panel-filter'

// Split out of poi-panel-filter.test.ts (same convention as poi-marker-view
// vs poi-marker-view-dispatch) once this coverage would have pushed that file past its
// file-size baseline.
describe('groupBoundingBox', () => {
	it('is the single point itself for a one-member group', () => {
		const bounds = groupBoundingBox([{ lat: 48.85, lon: 2.35 }])
		expect(bounds).toEqual({ minLat: 48.85, maxLat: 48.85, minLon: 2.35, maxLon: 2.35 })
	})

	it('spans the min/max of every member, independent of input order', () => {
		const bounds = groupBoundingBox([
			{ lat: 48.85, lon: 2.35 },
			{ lat: 48.9, lon: 2.3 },
			{ lat: 48.8, lon: 2.4 },
		])
		expect(bounds).toEqual({ minLat: 48.8, maxLat: 48.9, minLon: 2.3, maxLon: 2.4 })
	})
})
