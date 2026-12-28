// When a Moyen has left the POI it reached, judged on the
// readings of each person (or Tracker) rather than on the Moyen's trail. A dispersed crew's
// centre can stand where nobody is: it may never come within 50 m, or leave while someone is
// still on site. For a crew of one, this is the same rule as before: within 50 m, then two
// readings in a row past 75 m.
import { and, assignments, db, eq, gte, isNotNull, isNull, positions, trackers } from '@faufil/db'
import {
	CREW_MUTED_AFTER_MS,
	CREW_MUTED_PLACE_MAX_MS,
	type CrewContributor,
	type CrewReading,
	computeCrewPosition,
	haversineDistanceMeters,
} from '@faufil/domain'

import { ARRIVAL_PROXIMITY_METERS } from './poi-assignment-routing'

export const DEPARTURE_DISTANCE_METERS = 75
const DEPARTURE_READINGS = 2

type Point = { lat: number; lon: number }
type Dispatch = { startedAt: Date; arrivedAt: Date }

const byCapture = (a: CrewReading, b: CrewReading) =>
	a.capturedAt.getTime() - b.capturedAt.getTime()

function isFar(reading: CrewReading, poi: Point): boolean {
	return haversineDistanceMeters(reading, poi) > DEPARTURE_DISTANCE_METERS
}

type Sorted = { key: string; readings: Array<CrewReading> }

// How many of `readings` (in capture order) were captured at or before `at`.
function countUpTo(readings: ReadonlyArray<CrewReading>, at: number): number {
	let low = 0
	let high = readings.length
	while (low < high) {
		const middle = (low + high) >> 1
		if (readings[middle].capturedAt.getTime() <= at) low = middle + 1
		else high = middle
	}
	return low
}

// The readings that can decide a place at `at`: a silent place lasts 30 minutes, and whether
// it was apart is read against the others' readings nearest to it.
const PLACE_WINDOW_MS = CREW_MUTED_PLACE_MAX_MS + CREW_MUTED_AFTER_MS

// Whether every place kept at `at` is past 75 m, each on its last two readings. The person
// whose reading is judged also needs both after the arrival: a far reading on the way in says
// nothing about leaving. A silent person who was apart keeps its place 30 minutes at most,
// so one left on site holds the departure that long.
function hasLeftAt(
	contributors: ReadonlyArray<Sorted>,
	judged: { key: string; reading: CrewReading },
	poi: Point,
	dispatch: Dispatch,
): boolean {
	const at = judged.reading.capturedAt.getTime()
	const counts = contributors.map(({ readings }) => countUpTo(readings, at))
	// Cheap first: someone still sending from near the POI is a place that has not left.
	const nearAndLive = contributors.some(({ readings }, i) => {
		const last = readings[counts[i] - 1]
		return last && at - last.capturedAt.getTime() <= CREW_MUTED_AFTER_MS && !isFar(last, poi)
	})
	if (nearAndLive) return false
	const upTo = contributors.map(({ key, readings }, i) => ({
		key,
		readings: readings.slice(countUpTo(readings, at - PLACE_WINDOW_MS - 1), counts[i]),
	}))
	const position = computeCrewPosition(upTo, judged.reading.capturedAt)
	if (!position) return false
	return position.places.every((place) => {
		const i = contributors.findIndex((c) => c.key === place.key)
		const lastTwo = contributors[i].readings.slice(
			Math.max(0, counts[i] - DEPARTURE_READINGS),
			counts[i],
		)
		if (lastTwo.length < DEPARTURE_READINGS || !lastTwo.every((r) => isFar(r, poi))) return false
		return place.key !== judged.key || lastTwo.every((r) => r.capturedAt >= dispatch.arrivedAt)
	})
}

// The reading that completes the departure, and whose it is, or nothing. Readings before the
// Dépêche started say nothing about it. Coming within 50 m is judged on anyone's readings and
// may happen before the arrival (« Je suis arrivé » pressed a little after).
export function findCrewDeparture(
	contributors: ReadonlyArray<CrewContributor>,
	poi: Point,
	dispatch: Dispatch,
): { key: string; reading: CrewReading } | undefined {
	const sorted: Array<Sorted> = contributors.map((contributor) => ({
		key: contributor.key,
		readings: [...contributor.readings].sort(byCapture),
	}))
	const events = sorted
		.flatMap(({ key, readings }) => readings.map((reading) => ({ key, reading })))
		.filter(({ reading }) => reading.capturedAt >= dispatch.startedAt)
		.sort((a, b) => byCapture(a.reading, b.reading))
	let cameNear = false
	for (const event of events) {
		if (haversineDistanceMeters(event.reading, poi) <= ARRIVAL_PROXIMITY_METERS) cameNear = true
		if (!cameNear || event.reading.capturedAt < dispatch.arrivedAt || !isFar(event.reading, poi)) {
			continue
		}
		if (hasLeftAt(sorted, event, poi, dispatch)) return event
	}
	return undefined
}

// The readings `findCrewDeparture` needs: each current crew member's and each still-bound
// Tracker's since the Dépêche started, plus the 30 minutes before, during which a silent place
// still counts. Someone taken off the Moyen, or a Tracker unbound, holds nothing.
export async function loadDepartureContributors(
	operationId: string,
	assetId: string,
	since: Date,
): Promise<Array<CrewContributor>> {
	const crew = await db
		.select({ userId: assignments.userId })
		.from(assignments)
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.assetId, assetId),
				isNull(assignments.endedAt),
			),
		)
	const crewKeys = new Set(crew.map((row) => `user:${row.userId}`))
	const unbound = await db
		.select({ id: trackers.id })
		.from(trackers)
		.where(and(eq(trackers.operationId, operationId), isNotNull(trackers.endedAt)))
	const unboundKeys = new Set(unbound.map((row) => `tracker:${row.id}`))
	const rows = await db
		.select({
			userId: positions.userId,
			trackerId: positions.trackerId,
			lat: positions.lat,
			lon: positions.lon,
			accuracy: positions.accuracy,
			heading: positions.heading,
			speed: positions.speed,
			capturedAt: positions.capturedAt,
		})
		.from(positions)
		.where(
			and(
				eq(positions.operationId, operationId),
				eq(positions.assetId, assetId),
				gte(positions.capturedAt, new Date(since.getTime() - CREW_MUTED_PLACE_MAX_MS)),
			),
		)
	const byKey = new Map<string, Array<CrewReading>>()
	for (const { userId, trackerId, ...reading } of rows) {
		const key = userId ? `user:${userId}` : `tracker:${trackerId}`
		if (userId ? !crewKeys.has(key) : !trackerId || unboundKeys.has(key)) continue
		const readings = byKey.get(key)
		if (readings) readings.push(reading)
		else byKey.set(key, [reading])
	}
	return [...byKey].map(([key, readings]) => ({ key, readings }))
}
