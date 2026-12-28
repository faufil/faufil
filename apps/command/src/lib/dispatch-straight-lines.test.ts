import { describe, expect, it } from 'vitest'

import {
	type DispatchStraightLinesParams,
	buildDispatchStraightLinesGeoJSON,
} from './dispatch-straight-lines'

const assignment = {
	id: 'd1',
	assetId: 'a1',
	poiId: 'p1',
	targetAssetId: null,
	arrivedAt: null,
}

function params(overrides: Partial<DispatchStraightLinesParams> = {}): DispatchStraightLinesParams {
	return {
		assignments: [assignment],
		routes: [],
		positions: { a1: { lat: 45.8, lon: 4.9 }, a2: { lat: 45.7, lon: 5.0 } },
		poiById: new Map([['p1', { lat: 45.9, lon: 5.1 }]]),
		selectedAssetIds: new Set(),
		hoveredAssetId: null,
		...overrides,
	}
}

const okRoute = {
	poiAssignmentId: 'd1',
	status: 'ok',
	geometry: {
		type: 'LineString' as const,
		coordinates: [
			[4.9, 45.8],
			[5.1, 45.9],
		] as [number, number][],
	},
	durationSeconds: 60,
	distanceMeters: 1000,
}

describe('buildDispatchStraightLinesGeoJSON', () => {
	it('draws a straight line from the Moyen to its POI when no route exists', () => {
		const { features } = buildDispatchStraightLinesGeoJSON(params())
		expect(features).toHaveLength(1)
		expect(features[0].geometry.coordinates).toEqual([
			[4.9, 45.8],
			[5.1, 45.9],
		])
	})

	it('draws nothing once a route is computed', () => {
		const { features } = buildDispatchStraightLinesGeoJSON(
			params({ routes: [okRoute as DispatchStraightLinesParams['routes'][number]] }),
		)
		expect(features).toHaveLength(0)
	})

	it.each(['computing', 'not_found', 'unavailable'])(
		'draws the line while the route is %s',
		(s) => {
			const route = { ...okRoute, status: s, geometry: null }
			expect(buildDispatchStraightLinesGeoJSON(params({ routes: [route] })).features).toHaveLength(
				1,
			)
		},
	)

	it('draws nothing once the Moyen has arrived', () => {
		const arrived = { ...assignment, arrivedAt: '2026-12-22T10:00:00Z' }
		expect(buildDispatchStraightLinesGeoJSON(params({ assignments: [arrived] })).features).toEqual(
			[],
		)
	})

	it('aims at a mobile destination (another Moyen)', () => {
		const mobile = { ...assignment, poiId: null, targetAssetId: 'a2' }
		const { features } = buildDispatchStraightLinesGeoJSON(params({ assignments: [mobile] }))
		expect(features[0].geometry.coordinates[1]).toEqual([5.0, 45.7])
	})

	it('fades the line of a Moyen outside the focus', () => {
		const { features } = buildDispatchStraightLinesGeoJSON(params({ hoveredAssetId: 'a9' }))
		expect(features[0].properties.opacity).toBe(0.4)
	})
})
