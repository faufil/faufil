import { MAP_MEASURE_MAX_POINTS, type MapMeasureRouteResult } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	type MeasureLookup,
	type MeasurePoint,
	addPoint,
	measureIdentity,
	measureRouteKey,
	measureSummary,
	placePoints,
} from './measure-model'

const a: MeasurePoint = { kind: 'map', lat: 44.75, lon: 5.37 }
const b: MeasurePoint = { kind: 'map', lat: 44.73, lon: 5.4 }
const lookup = (assetAt = { lat: 44.7, lon: 5.42 }): MeasureLookup => ({
	asset: (id) => (id === 'laval' ? { ...assetAt, name: 'Binôme Laval' } : undefined),
	poi: (id) => (id === 'local' ? { lat: 44.76, lon: 5.36, name: 'Local' } : undefined),
})
const leg = (distanceMeters: number | null, durationSeconds: number | null) => ({
	geometry: {
		type: 'LineString' as const,
		coordinates: [
			[5.37, 44.75],
			[5.38, 44.74],
			[5.4, 44.73],
		] as [number, number][],
	},
	distanceMeters,
	durationSeconds,
})

describe('addPoint', () => {
	it('adds a point at the end', () => {
		expect(addPoint([a], b)).toEqual([a, b])
	})

	it('does not add the same Moyen twice in a row', () => {
		const laval: MeasurePoint = { kind: 'asset', id: 'laval' }
		expect(addPoint([a, laval], { kind: 'asset', id: 'laval' })).toEqual([a, laval])
		expect(addPoint([laval, a], laval)).toEqual([laval, a, laval])
	})

	it('stops at the server limit', () => {
		const full = Array.from({ length: MAP_MEASURE_MAX_POINTS }, () => a)
		expect(addPoint(full, b)).toBe(full)
	})
})

describe('placePoints', () => {
	it('takes the name of a snapped Moyen or POI', () => {
		const placed = placePoints([{ kind: 'poi', id: 'local' }, a], lookup())
		expect(placed.map((point) => point.name)).toEqual(['Local', null])
	})

	it('follows a snapped Moyen that moves', () => {
		const points: MeasurePoint[] = [a, { kind: 'asset', id: 'laval' }]
		const moved = placePoints(points, lookup({ lat: 44.71, lon: 5.43 }))
		expect(moved[1]).toMatchObject({ lat: 44.71, lon: 5.43 })
	})

	it('drops a Moyen without a position and a deleted POI', () => {
		const points: MeasurePoint[] = [a, { kind: 'asset', id: 'gone' }, { kind: 'poi', id: 'gone' }]
		expect(placePoints(points, lookup())).toHaveLength(1)
	})
})

describe('measureRouteKey', () => {
	it('keeps the same key while a Moyen moves less than about 100 m', () => {
		const points: MeasurePoint[] = [a, { kind: 'asset', id: 'laval' }]
		const key = (at: { lat: number; lon: number }) => {
			const placed = placePoints(points, lookup(at))
			return measureRouteKey(measureIdentity('foot', placed), placed)
		}
		expect(key({ lat: 44.7001, lon: 5.4201 })).toBe(key({ lat: 44.7002, lon: 5.4202 }))
		expect(key({ lat: 44.7001, lon: 5.4201 })).not.toBe(key({ lat: 44.702, lon: 5.4201 }))
	})
})

describe('measureSummary', () => {
	const placed = placePoints([a, b], lookup())

	it('measures as the crow flies without the server', () => {
		const summary = measureSummary('crow', placed, null)
		expect(summary.legs[0].state).toBe('straight')
		expect(summary.totalMeters).toBeGreaterThan(3000)
		expect(summary.totalMeters).toBeLessThan(3500)
		expect(summary.totalSeconds).toBeNull()
	})

	it('keeps the points when the mode changes', () => {
		const route: MapMeasureRouteResult = { status: 'ok', legs: [leg(4200, 900)] }
		expect(measureSummary('foot', placed, route).legs).toHaveLength(1)
		expect(measureSummary('crow', placed, route).legs[0].state).toBe('straight')
	})

	it('waits for the route on foot or by vehicle', () => {
		const summary = measureSummary('car', placed, null)
		expect(summary.legs[0].state).toBe('pending')
		expect(summary.totalMeters).toBeNull()
	})

	it('adds up the routed legs and their time', () => {
		const three = placePoints([a, b, a], lookup())
		const route: MapMeasureRouteResult = { status: 'ok', legs: [leg(4200, 900), leg(3000, 600)] }
		const summary = measureSummary('foot', three, route)
		expect(summary.legs.map((item) => item.state)).toEqual(['routed', 'routed'])
		expect(summary.legs[0].coordinates).toHaveLength(3)
		expect(summary).toMatchObject({ totalMeters: 7200, totalSeconds: 1500, atLeast: false })
	})

	it('counts a leg without a path as the crow flies, and says « at least »', () => {
		const three = placePoints([a, b, a], lookup())
		const route: MapMeasureRouteResult = { status: 'ok', legs: [leg(4200, 900), leg(null, null)] }
		const summary = measureSummary('foot', three, route)
		expect(summary.legs[1].state).toBe('noPath')
		expect(summary.legs[1].coordinates).toHaveLength(2)
		expect(summary.atLeast).toBe(true)
		expect(summary.totalMeters).toBeGreaterThan(4200 + 3000)
		expect(summary.totalSeconds).toBeNull()
	})

	it('draws every leg straight when no path joins the points', () => {
		const summary = measureSummary('car', placed, { status: 'not_found' })
		expect(summary.legs[0].state).toBe('noPath')
		expect(summary.atLeast).toBe(true)
	})

	it('says the route is unavailable when ORS is down', () => {
		const summary = measureSummary('foot', placed, { status: 'unavailable' })
		expect(summary.unavailable).toBe(true)
		expect(summary.legs[0].state).toBe('unavailable')
		expect(measureSummary('crow', placed, { status: 'unavailable' }).unavailable).toBe(false)
	})
})
