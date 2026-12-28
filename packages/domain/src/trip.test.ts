import { describe, expect, it } from 'vitest'

import { haversineDistanceMeters } from './geo'
import { type TripPoint, splitTrips, tripDistanceMeters, tripPath } from './trip'

const MINUTE = 60 * 1000
const T0 = new Date('2026-12-24T08:00:00Z').getTime()
const LAT = 48.85
// One reading every 10 s, ~100 m apart (36 km/h) along the parallel.
const STEP_MS = 10 * 1000
const STEP_DEG_LON = 100 / (111_320 * Math.cos((LAT * Math.PI) / 180))

interface Cursor {
	t: number
	lon: number
	points: TripPoint[]
}

function track(): Cursor {
	return { t: T0, lon: 2.35, points: [] }
}

function push(cursor: Cursor): void {
	cursor.points.push({ capturedAt: new Date(cursor.t), lat: LAT, lon: cursor.lon })
}

// Moves east for `minutes`, the first reading at the current spot.
function drive(cursor: Cursor, minutes: number): Cursor {
	const steps = (minutes * MINUTE) / STEP_MS
	for (let k = 0; k < steps; k++) {
		push(cursor)
		cursor.t += STEP_MS
		cursor.lon += STEP_DEG_LON
	}
	push(cursor)
	return cursor
}

// Stays put for `minutes`, still reporting every 10 s (a few metres of GPS noise).
function stay(cursor: Cursor, minutes: number): Cursor {
	const steps = (minutes * MINUTE) / STEP_MS
	for (let k = 0; k < steps; k++) {
		cursor.t += STEP_MS
		cursor.points.push({
			capturedAt: new Date(cursor.t),
			lat: LAT + (k % 2 ? 0.00002 : -0.00002),
			lon: cursor.lon,
		})
	}
	return cursor
}

// Silent for `minutes`, then one reading `meters` further east.
function silence(cursor: Cursor, minutes: number, meters: number): Cursor {
	cursor.t += minutes * MINUTE
	cursor.lon += (meters / 100) * STEP_DEG_LON
	push(cursor)
	return cursor
}

const LATER = new Date(T0 + 24 * 60 * MINUTE)

describe('splitTrips', () => {
	it('no position: no Trajet', () => {
		expect(splitTrips({ points: [], dispatches: [], pauses: [], now: LATER })).toEqual([])
	})

	it('a Dépêche with a 12-minute stop is one Trajet, the stop listed', () => {
		const c = track()
		drive(c, 10)
		stay(c, 12)
		drive(c, 10)
		const trips = splitTrips({
			points: c.points,
			dispatches: [
				{
					id: 'd1',
					startedAt: new Date(T0),
					arrivedAt: new Date(c.t),
					endedAt: new Date(c.t),
				},
			],
			pauses: [],
			now: LATER,
		})
		expect(trips).toHaveLength(1)
		const [trip] = trips
		expect(trip).toMatchObject({ id: 'd1', dispatchId: 'd1', endedAt: new Date(c.t) })
		expect(trip?.stops).toHaveLength(1)
		expect(trip?.stops[0]?.durationMs).toBeGreaterThanOrEqual(12 * MINUTE - STEP_MS)
		// 20 minutes at 36 km/h, the stop's GPS noise filtered out.
		expect(trip?.distanceMeters).toBeGreaterThan(11_500)
		expect(trip?.distanceMeters).toBeLessThan(12_500)
	})

	it('a 5-minute stop between two moves makes two Trajets', () => {
		const c = track()
		drive(c, 10)
		stay(c, 5)
		drive(c, 10)
		const trips = splitTrips({ points: c.points, dispatches: [], pauses: [], now: LATER })
		expect(trips).toHaveLength(2)
		expect(trips.every((trip) => trip.dispatchId === null && trip.stops.length === 0)).toBe(true)
		// Most recent first; the second one starts when the Moyen leaves the stop.
		const [second, first] = trips
		expect(first?.startedAt).toEqual(new Date(T0))
		expect(second?.startedAt.getTime()).toBe(T0 + 15 * MINUTE)
		expect(first?.endedAt?.getTime()).toBe(T0 + 10 * MINUTE)
		expect(second?.id).toBe(new Date(T0 + 15 * MINUTE).toISOString())
	})

	it('a 4-minute stop does not cut the Trajet', () => {
		const c = track()
		drive(c, 10)
		stay(c, 4)
		drive(c, 10)
		const trips = splitTrips({ points: c.points, dispatches: [], pauses: [], now: LATER })
		expect(trips).toHaveLength(1)
		expect(trips[0]?.startedAt).toEqual(new Date(T0))
	})

	it('a still phone that stops sending is a stop, not a gap', () => {
		const c = track()
		drive(c, 10)
		silence(c, 20, 10)
		drive(c, 10)
		const trips = splitTrips({ points: c.points, dispatches: [], pauses: [], now: LATER })
		expect(trips).toHaveLength(2)
		expect(trips.every((trip) => trip.gaps.length === 0)).toBe(true)
	})

	it('a 13-minute gap is listed and kept out of the distance, the Trajet goes on', () => {
		const c = track()
		drive(c, 10)
		silence(c, 13, 5000)
		drive(c, 10)
		const trips = splitTrips({ points: c.points, dispatches: [], pauses: [], now: LATER })
		expect(trips).toHaveLength(1)
		const [trip] = trips
		expect(trip?.gaps).toHaveLength(1)
		expect(trip?.gaps[0]?.endedAt.getTime()).toBe(T0 + 23 * MINUTE)
		expect(trip?.gaps[0]?.distanceMeters).toBeGreaterThan(4900)
		expect(trip?.distanceMeters).toBeLessThan(12_500)
	})

	it('a gap over 30 minutes ends an undispatched Trajet, never a Dépêche', () => {
		const c = track()
		drive(c, 10)
		silence(c, 40, 5000)
		drive(c, 10)
		expect(splitTrips({ points: c.points, dispatches: [], pauses: [], now: LATER })).toHaveLength(2)
		const dispatched = splitTrips({
			points: c.points,
			dispatches: [{ id: 'd1', startedAt: new Date(T0), arrivedAt: new Date(c.t), endedAt: null }],
			pauses: [],
			now: LATER,
		})
		expect(dispatched).toHaveLength(1)
		expect(dispatched[0]?.gaps).toHaveLength(1)
	})

	it('a Pause ends an undispatched Trajet', () => {
		const c = track()
		drive(c, 10)
		const pauseStart = new Date(c.t + MINUTE)
		c.t += 3 * MINUTE
		const pauseEnd = new Date(c.t - MINUTE)
		drive(c, 10)
		const trips = splitTrips({
			points: c.points,
			dispatches: [],
			pauses: [{ start: pauseStart, end: pauseEnd }],
			now: LATER,
		})
		expect(trips).toHaveLength(2)
		expect(trips[1]?.endedAt?.getTime()).toBe(T0 + 10 * MINUTE)
	})

	it('a Trajet in progress has no end, a Dépêche in progress neither', () => {
		const c = track()
		drive(c, 10)
		const now = new Date(c.t + 30 * 1000)
		expect(splitTrips({ points: c.points, dispatches: [], pauses: [], now })[0]?.endedAt).toBeNull()
		const [dispatched] = splitTrips({
			points: c.points,
			dispatches: [{ id: 'd1', startedAt: new Date(T0), arrivedAt: null, endedAt: null }],
			pauses: [],
			now,
		})
		expect(dispatched).toMatchObject({ id: 'd1', endedAt: null })
		// Silent for 10 minutes, the Moyen may be stopped: the Trajet ends at its last reading.
		const silent = splitTrips({
			points: c.points,
			dispatches: [],
			pauses: [],
			now: new Date(c.t + 10 * MINUTE),
		})
		expect(silent[0]?.endedAt).toEqual(new Date(c.t))
	})

	it('an undispatched Trajet under 100 m is not returned', () => {
		const c = track()
		for (let k = 0; k < 3; k++) {
			push(c)
			c.t += STEP_MS
			c.lon += 0.3 * STEP_DEG_LON
		}
		expect(splitTrips({ points: c.points, dispatches: [], pauses: [], now: LATER })).toEqual([])
	})

	it('readings before and after a Dépêche make their own Trajets', () => {
		const c = track()
		drive(c, 10)
		const start = c.t
		drive(c, 10)
		const end = c.t
		c.t += STEP_MS
		drive(c, 10)
		const trips = splitTrips({
			points: c.points,
			dispatches: [
				{ id: 'd1', startedAt: new Date(start), arrivedAt: new Date(end), endedAt: null },
			],
			pauses: [],
			now: LATER,
		})
		expect(trips.map((trip) => trip.dispatchId)).toEqual([null, 'd1', null])
	})
})

describe('tripDistanceMeters', () => {
	it('ignores jitter under 10 m', () => {
		const points: TripPoint[] = Array.from({ length: 50 }, (_, k) => ({
			capturedAt: new Date(T0 + k * 1000),
			lat: LAT + (k % 2 ? 0.00003 : 0),
			lon: 2.35,
		}))
		expect(tripDistanceMeters(points, { start: 0, end: 49 }, [])).toBe(0)
		expect(haversineDistanceMeters(points[0] as TripPoint, points[1] as TripPoint)).toBeGreaterThan(
			3,
		)
	})
})

describe('tripPath', () => {
	it('thins to the cap and cuts at gaps', () => {
		const c = track()
		drive(c, 60)
		silence(c, 13, 5000)
		drive(c, 60)
		const [trip] = splitTrips({ points: c.points, dispatches: [], pauses: [], now: LATER })
		if (!trip) throw new Error('no trip')
		const pieces = tripPath(c.points, trip, 500)
		expect(pieces).toHaveLength(2)
		expect(pieces.flat().length).toBeLessThanOrEqual(500)
		expect(pieces[0]?.[0]).toEqual([c.points[0]?.lon, LAT])
		expect(pieces[1]?.at(-1)).toEqual([c.points.at(-1)?.lon, LAT])
	})
})
