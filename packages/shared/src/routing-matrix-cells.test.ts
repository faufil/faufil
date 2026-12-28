import { describe, expect, it } from 'vitest'

import { OrsMatrixProvider } from './routing-matrix'

describe('OrsMatrixProvider, points at the same coordinates', () => {
	it('gives 0 between two points at the same coordinates, even when ORS answers null', async () => {
		const provider = new OrsMatrixProvider('http://ors.local', async () =>
			// What ORS answers when every point of the request is at the same place.
			Response.json({
				durations: [
					[null, null, null],
					[null, null, null],
					[null, null, null],
				],
				distances: [
					[null, null, null],
					[null, null, null],
					[null, null, null],
				],
			}),
		)
		const result = await provider.matrix({
			profile: 'pedestrian',
			locations: [
				{ key: 'asset', lat: 48, lon: 2 },
				{ key: 'poi', lat: 48, lon: 2 },
				{ key: 'away', lat: 48.1, lon: 2 },
			],
			avoidPolygons: [],
		})
		expect(result.status).toBe('ok')
		if (result.status === 'ok') {
			expect(result.durations[0]?.[1]).toBe(0)
			expect(result.durations[1]?.[0]).toBe(0)
			expect(result.distances[0]?.[1]).toBe(0)
			expect(result.durations[1]?.[1]).toBe(0)
			// A point elsewhere that ORS cannot reach stays unreachable.
			expect(result.durations[0]?.[2]).toBeNull()
			expect(result.distances[2]?.[1]).toBeNull()
		}
	})
})
