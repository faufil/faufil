import { describe, expect, it } from 'vitest'

import { circlePolygon, destinationPoint, haversineDistanceMeters, isPointInPolygon } from './geo'
import { estimateGhostPoint } from './position-estimate-ghost'
import type { RouteGeometry } from './routing'

const NOW = new Date('2026-12-23T12:00:00Z')
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000)
const START = { lat: 44.7, lon: 5.4 }

// A straight route due east, 10 km long, starting at START.
const END = destinationPoint(START, 90, 10_000)
const EAST_ROUTE: RouteGeometry = {
	type: 'LineString',
	coordinates: [
		[START.lon, START.lat],
		[END.lon, END.lat],
	],
}

const last = (overrides: Partial<Parameters<typeof estimateGhostPoint>[0]['last']> = {}) => ({
	...START,
	heading: 0,
	speed: 1.5,
	lastCapturedAt: minutesAgo(5),
	...overrides,
})

describe('estimateGhostPoint, with a route', () => {
	it('moves along the route at the average speed', () => {
		const ghost = estimateGhostPoint({
			last: last(),
			route: { geometry: EAST_ROUTE, distanceMeters: 10_000, durationSeconds: 600 },
			averageSpeedMps: 10,
			area: null,
			now: NOW,
		})
		expect(ghost?.onRoute).toBe(true)
		// 5 minutes at 10 m/s = 3 km along the route.
		expect(haversineDistanceMeters(START, ghost as { lat: number; lon: number })).toBeCloseTo(
			3000,
			-1,
		)
	})

	it('falls back on the speed the route planned when there is no average', () => {
		const ghost = estimateGhostPoint({
			last: last(),
			route: { geometry: EAST_ROUTE, distanceMeters: 10_000, durationSeconds: 1000 },
			averageSpeedMps: null,
			area: null,
			now: NOW,
		})
		// 10 m/s planned, 5 minutes.
		expect(haversineDistanceMeters(START, ghost as { lat: number; lon: number })).toBeCloseTo(
			3000,
			-1,
		)
	})

	it('stops at the destination', () => {
		const ghost = estimateGhostPoint({
			last: last({ lastCapturedAt: minutesAgo(50) }),
			route: { geometry: EAST_ROUTE, distanceMeters: 10_000, durationSeconds: 600 },
			averageSpeedMps: 10,
			area: null,
			now: NOW,
		})
		expect(ghost?.lat).toBeCloseTo(END.lat, 6)
		expect(ghost?.lon).toBeCloseTo(END.lon, 6)
	})

	it('starts from the point of the route closest to the last position', () => {
		const offRoute = destinationPoint(START, 0, 200) // 200 m north of the route start
		const ghost = estimateGhostPoint({
			last: last({ ...offRoute, lastCapturedAt: minutesAgo(2.5) }),
			route: { geometry: EAST_ROUTE, distanceMeters: 10_000, durationSeconds: 600 },
			averageSpeedMps: 10,
			area: null,
			now: NOW,
		})
		// On the route line (same latitude as START), 1.5 km east of its start.
		expect(ghost?.lat).toBeCloseTo(START.lat, 4)
		expect(haversineDistanceMeters(START, ghost as { lat: number; lon: number })).toBeCloseTo(
			1500,
			-1,
		)
	})

	it('has no point without any speed', () => {
		expect(
			estimateGhostPoint({
				last: last(),
				route: { geometry: EAST_ROUTE, distanceMeters: null, durationSeconds: null },
				averageSpeedMps: null,
				area: null,
				now: NOW,
			}),
		).toBeNull()
	})
})

describe('estimateGhostPoint, without a route', () => {
	it('goes straight in the last direction at the last speed', () => {
		const ghost = estimateGhostPoint({
			last: last({ heading: 90, speed: 2 }),
			route: null,
			averageSpeedMps: null,
			area: { status: 'circle', radiusMeters: 600 },
			now: NOW,
		})
		expect(ghost?.onRoute).toBe(false)
		// 5 minutes at 2 m/s = 600 m due east.
		expect(ghost?.lat).toBeCloseTo(START.lat, 4)
		expect(ghost && ghost.lon > START.lon).toBe(true)
		expect(haversineDistanceMeters(START, ghost as { lat: number; lon: number })).toBeCloseTo(
			600,
			-1,
		)
	})

	it('stops at the edge of the isochrone', () => {
		const polygon = circlePolygon(START, 300, 64)
		const ghost = estimateGhostPoint({
			last: last({ heading: 90, speed: 2 }),
			route: null,
			averageSpeedMps: null,
			area: { status: 'ok', polygon, minutes: 5 },
			now: NOW,
		})
		expect(ghost).not.toBeNull()
		expect(isPointInPolygon(ghost as { lat: number; lon: number }, polygon)).toBe(true)
		expect(haversineDistanceMeters(START, ghost as { lat: number; lon: number })).toBeGreaterThan(
			280,
		)
	})

	it('never leaves a concave isochrone, even when the line comes back inside it', () => {
		// A "C": the line due east leaves the zone at ~100 m and re-enters further on.
		const ring: [number, number][] = [
			[-0.001, -0.002],
			[0.01, -0.002],
			[0.01, 0.002],
			[0.002, 0.002],
			[0.002, 0.001],
			[0.008, 0.001],
			[0.008, -0.001],
			[0.001, -0.001],
			[0.001, 0.002],
			[-0.001, 0.002],
			[-0.001, -0.002],
		]
		const polygon = {
			type: 'Polygon' as const,
			coordinates: [ring.map(([x, y]) => [START.lon + x, START.lat + y] as [number, number])],
		}
		const ghost = estimateGhostPoint({
			last: last({ heading: 90, speed: 2 }),
			route: null,
			averageSpeedMps: null,
			area: { status: 'ok', polygon, minutes: 10 },
			now: NOW,
		})
		expect(ghost).not.toBeNull()
		// Still inside the first arm: east of START by less than 0.001°.
		expect((ghost as { lon: number }).lon - START.lon).toBeLessThan(0.001)
	})

	it('has no point when the direction is unknown, the speed absent or too low', () => {
		const area = { status: 'circle' as const, radiusMeters: 600 }
		for (const overrides of [{ heading: null }, { speed: null }, { speed: 0.4 }]) {
			expect(
				estimateGhostPoint({
					last: last(overrides),
					route: null,
					averageSpeedMps: null,
					area,
					now: NOW,
				}),
			).toBeNull()
		}
	})

	it('has no point until the zone is known, or when there is none', () => {
		for (const area of [null, { status: 'none' as const }]) {
			expect(
				estimateGhostPoint({ last: last(), route: null, averageSpeedMps: null, area, now: NOW }),
			).toBeNull()
		}
	})
})

describe('isPointInPolygon', () => {
	it('tells inside from outside', () => {
		const polygon = circlePolygon(START, 100)
		expect(isPointInPolygon(START, polygon)).toBe(true)
		expect(isPointInPolygon(destinationPoint(START, 0, 200), polygon)).toBe(false)
	})
})
