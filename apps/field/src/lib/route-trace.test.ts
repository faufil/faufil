import { buildRouteTraceGeoJSON } from './route-trace'

const okRoute = {
	id: 'route-1',
	poiAssignmentId: 'assignment-1',
	status: 'ok' as const,
	geometry: {
		type: 'LineString' as const,
		coordinates: [
			[2.35, 48.85],
			[2.36, 48.86],
		] as [number, number][],
	},
	durationSeconds: 684.2,
	distanceMeters: 950,
	steps: [],
	profile: 'vehicle' as const,
	activeZoneIds: [],
	computedAt: new Date().toISOString(),
	createdAt: new Date().toISOString(),
}

describe('buildRouteTraceGeoJSON', () => {
	it("draws the full route matching the caller's own active destination when position isn't known yet", () => {
		const result = buildRouteTraceGeoJSON([okRoute], 'assignment-1', undefined)

		expect(result.geoJSON.features).toHaveLength(1)
		expect(result.geoJSON.features[0]).toMatchObject({
			type: 'Feature',
			id: 'assignment-1',
			geometry: okRoute.geometry,
		})
		expect(result.distanceToRouteMeters).toBeNull()
	})

	it("ignores another assignment's route", () => {
		const result = buildRouteTraceGeoJSON([okRoute], 'assignment-2', undefined)

		expect(result.geoJSON.features).toHaveLength(0)
	})

	it('draws nothing when there is no active destination', () => {
		const result = buildRouteTraceGeoJSON([okRoute], undefined, undefined)

		expect(result.geoJSON.features).toHaveLength(0)
	})

	it('draws nothing for a not_found route, even if it matches', () => {
		const result = buildRouteTraceGeoJSON(
			[
				{
					...okRoute,
					status: 'not_found' as const,
					geometry: null,
					durationSeconds: null,
					distanceMeters: null,
				},
			],
			'assignment-1',
			undefined,
		)

		expect(result.geoJSON.features).toHaveLength(0)
	})

	it('draws nothing for an unavailable route, even if it matches', () => {
		const result = buildRouteTraceGeoJSON(
			[
				{
					...okRoute,
					status: 'unavailable' as const,
					geometry: null,
					durationSeconds: null,
					distanceMeters: null,
				},
			],
			'assignment-1',
			undefined,
		)

		expect(result.geoJSON.features).toHaveLength(0)
	})

	it('handles an undefined routes list', () => {
		const result = buildRouteTraceGeoJSON(undefined, 'assignment-1', undefined)

		expect(result.geoJSON.features).toHaveLength(0)
	})

	// Masking + deviation distance, once a live position is known.
	it('masks the already-travelled portion once a position is known, and reports the deviation distance', () => {
		const result = buildRouteTraceGeoJSON([okRoute], 'assignment-1', { lat: 48.85, lon: 2.35 })

		expect(result.geoJSON.features).toHaveLength(1)
		expect(result.distanceToRouteMeters).toBeCloseTo(0, 1)
		const geometry = result.geoJSON.features[0]?.geometry as GeoJSON.LineString
		expect(geometry.coordinates[0]).toEqual([2.35, 48.85])
	})

	it('reports a large distanceToRouteMeters once the position has deviated far off the route', () => {
		const result = buildRouteTraceGeoJSON([okRoute], 'assignment-1', { lat: 49.0, lon: 2.35 })

		expect(result.distanceToRouteMeters).toBeGreaterThan(1000)
	})
})
