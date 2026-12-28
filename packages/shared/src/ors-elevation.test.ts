import { describe, expect, it, vi } from 'vitest'

import { OrsRoutingProvider } from './routing'
import { OrsRouteViaProvider } from './routing-via'

// ORS asked with `elevation: true`: climb and steps per Tournée leg, slope-adjusted
// walking time, and the Dépêche timed the same way as the leg it replaces.

const A = { lat: 45.0, lon: 6.0 }
const B = { lat: 45.01, lon: 6.0 }
const C = { lat: 45.02, lon: 6.0 }

// A → B climbs 300 m (with 2 m of noise), B → C goes down 100 m. Each leg is 1 h on the flat.
const threeD: [number, number, number][] = [
	[6.0, 45.0, 1000],
	[6.0, 45.005, 1002],
	[6.0, 45.01, 1300],
	[6.0, 45.015, 1250],
	[6.0, 45.02, 1200],
]

const stepAt = (from: number, to: number, type: number) => ({
	type,
	instruction: 'Turn',
	name: '-',
	distance: 100,
	way_points: [from, to],
})

function viaAnswer(coordinates: number[][]) {
	return {
		features: [
			{
				geometry: { type: 'LineString', coordinates },
				properties: {
					way_points: [0, 2, 4],
					segments: [
						{ duration: 3_600, distance: 5_000, steps: [stepAt(0, 1, 1), stepAt(1, 2, 10)] },
						{ duration: 3_600, distance: 5_000, steps: [stepAt(2, 3, 0), stepAt(4, 4, 10)] },
					],
				},
			},
		],
	}
}

const answering = (body: unknown) =>
	vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body)))

describe('Tournée legs with elevation', () => {
	it('asks ORS for altitudes and keeps a two-dimensional geometry', async () => {
		const fetch = answering(viaAnswer(threeD))
		const result = await new OrsRouteViaProvider('http://ors', fetch).routeVia({
			profile: 'pedestrian',
			points: [A, B, C],
			avoidPolygons: [],
		})
		expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body)).elevation).toBe(true)
		if (result.status !== 'ok') throw new Error(result.status)
		expect(result.legs[0]?.geometry.coordinates).toEqual([
			[6.0, 45.0],
			[6.0, 45.005],
			[6.0, 45.01],
		])
	})

	it('gives each leg its own climb, steps counted from its start, and slope time on foot', async () => {
		const result = await new OrsRouteViaProvider(
			'http://ors',
			answering(viaAnswer(threeD)),
		).routeVia({ profile: 'pedestrian', points: [A, B, C], avoidPolygons: [] })
		if (result.status !== 'ok') throw new Error(result.status)
		const [first, second] = result.legs
		expect(first?.ascentMeters).toBe(300)
		expect(second?.ascentMeters).toBe(0)
		// 300 m up = 1 h of slope, 1 h on the flat: 1 h 30.
		expect(first?.durationSeconds).toBe(5_400)
		// 100 m down = 12 min of slope: 1 h 06.
		expect(second?.durationSeconds).toBe(3_960)
		expect(first?.steps.map((step) => step.wayPoints)).toEqual([
			[0, 1],
			[1, 2],
		])
		expect(second?.steps).toEqual([
			{ type: 0, instruction: 'Turn', name: null, distanceMeters: 100, wayPoints: [0, 1] },
			{ type: 10, instruction: 'Turn', name: null, distanceMeters: 100, wayPoints: [2, 2] },
		])
	})

	it('keeps ORS time and an unknown climb when every altitude is 0', async () => {
		const flat = threeD.map(([lon, lat]) => [lon, lat, 0])
		const result = await new OrsRouteViaProvider('http://ors', answering(viaAnswer(flat))).routeVia(
			{
				profile: 'pedestrian',
				points: [A, B, C],
				avoidPolygons: [],
			},
		)
		if (result.status !== 'ok') throw new Error(result.status)
		expect(result.legs.map((leg) => [leg.ascentMeters, leg.durationSeconds])).toEqual([
			[null, 3_600],
			[null, 3_600],
		])
	})

	it('reads an answer without altitudes, as before', async () => {
		const twoD = threeD.map(([lon, lat]) => [lon, lat])
		const result = await new OrsRouteViaProvider('http://ors', answering(viaAnswer(twoD))).routeVia(
			{
				profile: 'pedestrian',
				points: [A, B, C],
				avoidPolygons: [],
			},
		)
		if (result.status !== 'ok') throw new Error(result.status)
		expect(result.legs[0]).toMatchObject({ ascentMeters: null, durationSeconds: 3_600 })
	})

	it('never corrects a vehicle', async () => {
		const result = await new OrsRouteViaProvider(
			'http://ors',
			answering(viaAnswer(threeD)),
		).routeVia({ profile: 'vehicle', points: [A, B, C], avoidPolygons: [] })
		if (result.status !== 'ok') throw new Error(result.status)
		expect(result.legs.map((leg) => leg.durationSeconds)).toEqual([3_600, 3_600])
		expect(result.legs[0]?.ascentMeters).toBe(300)
	})
})

describe('Dépêche with elevation', () => {
	const legAB = threeD.slice(0, 3)
	const dispatchAnswer = {
		features: [
			{
				geometry: { type: 'LineString', coordinates: legAB },
				properties: {
					summary: { duration: 3_600, distance: 5_000 },
					segments: [{ duration: 3_600, distance: 5_000, steps: [stepAt(0, 2, 10)] }],
				},
			},
		],
	}
	const legAnswer = {
		features: [
			{
				geometry: { type: 'LineString', coordinates: legAB },
				properties: {
					way_points: [0, 2],
					segments: [{ duration: 3_600, distance: 5_000, steps: [stepAt(0, 2, 10)] }],
				},
			},
		],
	}

	it('asks for altitudes and gives the same time as the same trip planned in a Tournée', async () => {
		const fetch = answering(dispatchAnswer)
		const dispatch = await new OrsRoutingProvider('http://ors', fetch).route({
			profile: 'pedestrian',
			from: A,
			to: B,
			avoidPolygons: [],
		})
		const planned = await new OrsRouteViaProvider('http://ors', answering(legAnswer)).routeVia({
			profile: 'pedestrian',
			points: [A, B],
			avoidPolygons: [],
		})
		expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body)).elevation).toBe(true)
		if (dispatch.status !== 'ok' || planned.status !== 'ok') throw new Error('not ok')
		expect(dispatch.durationSeconds).toBe(5_400)
		expect(planned.legs[0]?.durationSeconds).toBe(dispatch.durationSeconds)
		expect(dispatch.geometry.coordinates).toEqual(legAB.map(([lon, lat]) => [lon, lat]))
	})
})
