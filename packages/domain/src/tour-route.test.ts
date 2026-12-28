import { describe, expect, it } from 'vitest'

import { tourLegSchema } from './tour-route'

describe('tourLegSchema', () => {
	it('reads a leg stored before climb and steps existed', () => {
		const stored = {
			poiId: '00000000-0000-4000-8000-000000000001',
			status: 'ok',
			geometry: {
				type: 'LineString',
				coordinates: [
					[2, 41],
					[2, 42],
				],
			},
			durationSeconds: 100,
			distanceMeters: 1000,
		}
		expect(tourLegSchema.parse(stored)).toEqual({ ...stored, ascentMeters: null, steps: [] })
	})
})
