import { describe, expect, it, vi } from 'vitest'

import { ORS_MAX_WAY_POINTS, OrsRouteViaProvider } from './routing-via'

const point = (lat: number) => ({ lat, lon: 2 })

// Answers like ORS: one geometry vertex and a midpoint per requested point.
function orsFetch() {
	return vi.fn(async (_url: string, init?: RequestInit) => {
		const { coordinates } = JSON.parse(String(init?.body)) as { coordinates: [number, number][] }
		const geometry = coordinates.flatMap(([lon, lat], index) =>
			index === 0
				? [[lon, lat]]
				: [
						[lon, lat - 0.5],
						[lon, lat],
					],
		)
		return new Response(
			JSON.stringify({
				features: [
					{
						geometry: { type: 'LineString', coordinates: geometry },
						properties: {
							way_points: coordinates.map((_, index) => index * 2),
							segments: coordinates.slice(1).map((_, index) => ({
								duration: (index + 1) * 10,
								distance: (index + 1) * 100,
							})),
						},
					},
				],
			}),
		)
	})
}

describe('OrsRouteViaProvider', () => {
	it('makes one call and splits the answer into one leg per pair of points', async () => {
		const fetch = orsFetch()
		const result = await new OrsRouteViaProvider('http://ors', fetch).routeVia({
			profile: 'vehicle',
			points: [point(1), point(2), point(3)],
			avoidPolygons: [],
		})
		expect(fetch).toHaveBeenCalledTimes(1)
		expect(fetch.mock.calls[0]?.[0]).toBe('http://ors/v2/directions/driving-car/geojson')
		expect(result).toMatchObject({
			status: 'ok',
			legs: [
				{
					geometry: {
						type: 'LineString',
						coordinates: [
							[2, 1],
							[2, 1.5],
							[2, 2],
						],
					},
					durationSeconds: 10,
					distanceMeters: 100,
				},
				{
					geometry: {
						type: 'LineString',
						coordinates: [
							[2, 2],
							[2, 2.5],
							[2, 3],
						],
					},
					durationSeconds: 20,
					distanceMeters: 200,
				},
			],
		})
	})

	it('cuts a long Tournée at the ORS way point limit without losing a leg', async () => {
		const fetch = orsFetch()
		const result = await new OrsRouteViaProvider('http://ors', fetch).routeVia({
			profile: 'pedestrian',
			points: Array.from({ length: ORS_MAX_WAY_POINTS + 10 }, (_, index) => point(index)),
			avoidPolygons: [],
		})
		expect(fetch).toHaveBeenCalledTimes(2)
		expect(result.status === 'ok' && result.legs).toHaveLength(ORS_MAX_WAY_POINTS + 9)
	})

	it.each([
		[404, 'not_found'],
		[500, 'unavailable'],
	])('maps HTTP %i to %s', async (status, expected) => {
		const provider = new OrsRouteViaProvider('http://ors', async () => new Response('', { status }))
		const result = await provider.routeVia({
			profile: 'vehicle',
			points: [point(1), point(2)],
			avoidPolygons: [],
		})
		expect(result.status).toBe(expected)
	})
})
