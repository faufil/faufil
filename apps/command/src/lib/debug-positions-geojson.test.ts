import { describe, expect, it } from 'vitest'

import { buildDebugPositionsGeoJSON } from './debug-positions-geojson'

describe('buildDebugPositionsGeoJSON', () => {
	it('builds one line per user', () => {
		const { geoJSON, lines } = buildDebugPositionsGeoJSON([
			{ userId: 'u1', userName: 'Alice', lat: 1, lon: 1, capturedAt: '2026-01-01T00:00:00Z' },
			{ userId: 'u1', userName: 'Alice', lat: 2, lon: 2, capturedAt: '2026-01-01T00:01:00Z' },
			{ userId: 'u2', userName: 'Bob', lat: 3, lon: 3, capturedAt: '2026-01-01T00:00:00Z' },
			{ userId: 'u2', userName: 'Bob', lat: 4, lon: 4, capturedAt: '2026-01-01T00:01:00Z' },
		])

		expect(geoJSON.features).toHaveLength(2)
		expect(lines).toHaveLength(2)
		expect(lines.map((l) => l.userName).sort()).toEqual(['Alice', 'Bob'])
	})

	it('sorts each user line chronologically regardless of input (fetch) order', () => {
		const { geoJSON } = buildDebugPositionsGeoJSON([
			{ userId: 'u1', userName: 'Alice', lat: 2, lon: 2, capturedAt: '2026-01-01T00:01:00Z' },
			{ userId: 'u1', userName: 'Alice', lat: 1, lon: 1, capturedAt: '2026-01-01T00:00:00Z' },
			{ userId: 'u1', userName: 'Alice', lat: 3, lon: 3, capturedAt: '2026-01-01T00:02:00Z' },
		])

		expect(geoJSON.features[0]?.geometry.coordinates).toEqual([
			[1, 1],
			[2, 2],
			[3, 3],
		])
	})

	it('gives each user a distinct color', () => {
		const { lines } = buildDebugPositionsGeoJSON([
			{ userId: 'u1', userName: 'Alice', lat: 1, lon: 1, capturedAt: '2026-01-01T00:00:00Z' },
			{ userId: 'u1', userName: 'Alice', lat: 2, lon: 2, capturedAt: '2026-01-01T00:01:00Z' },
			{ userId: 'u2', userName: 'Bob', lat: 3, lon: 3, capturedAt: '2026-01-01T00:00:00Z' },
			{ userId: 'u2', userName: 'Bob', lat: 4, lon: 4, capturedAt: '2026-01-01T00:01:00Z' },
		])

		expect(lines[0]?.color).not.toBe(lines[1]?.color)
	})

	it('omits a line for a user with only a single point, but still reports them (legend)', () => {
		const { geoJSON, lines } = buildDebugPositionsGeoJSON([
			{ userId: 'u1', userName: 'Alice', lat: 1, lon: 1, capturedAt: '2026-01-01T00:00:00Z' },
		])

		expect(geoJSON.features).toHaveLength(0)
		expect(lines).toHaveLength(1)
		expect(lines[0]?.userName).toBe('Alice')
	})

	it('returns an empty result for no rows', () => {
		const { geoJSON, lines } = buildDebugPositionsGeoJSON([])

		expect(geoJSON.features).toHaveLength(0)
		expect(lines).toHaveLength(0)
	})
})
