import { haversineDistanceMeters } from './geo'

// A Moyen's Trace cut into Trajets, computed at read time and never
// stored. Pure functions: the router (`assetSheet`) reads positions, Dépêches and Pauses
// and hands them over.
//
// 5 minutes is André's choice. The other thresholds are proposals that have not been
// measured on real traces yet; they all live here so a later tuning touches one place.
export const TRIP_STOP_RADIUS_METERS = 50
export const TRIP_STOP_MIN_DURATION_MS = 5 * 60 * 1000
export const TRIP_GAP_MIN_DURATION_MS = 5 * 60 * 1000
// Above this, a gap ends an undispatched Trajet. During a Dépêche it never does.
export const TRIP_GAP_ENDS_TRIP_MS = 30 * 60 * 1000
// An undispatched Trajet shorter than this is GPS wandering, not a move: not returned.
export const TRIP_MIN_UNDISPATCHED_DISTANCE_METERS = 100
// A reading closer than this to the last point kept adds nothing to the distance.
export const TRIP_GPS_JITTER_METERS = 10
// A stop names the POI within this distance of it.
export const TRIP_STOP_POI_RADIUS_METERS = 50

export interface TripPoint {
	capturedAt: Date
	lat: number
	lon: number
}

export interface TripDispatch {
	id: string
	startedAt: Date
	arrivedAt: Date | null
	endedAt: Date | null
}

export interface TripPause {
	start: Date
	end: Date | null
}

export interface TripStop {
	startedAt: Date
	durationMs: number
	lat: number
	lon: number
}

export interface TripGap {
	startedAt: Date
	endedAt: Date
	distanceMeters: number
}

export interface Trip {
	// The Dépêche's id, otherwise the departure instant (ISO string): stable across reads.
	id: string
	dispatchId: string | null
	startedAt: Date
	// null while the Trajet is in progress
	endedAt: Date | null
	distanceMeters: number
	stops: TripStop[]
	gaps: TripGap[]
	// Indices into `points` (inclusive), -1/-1 when the Trajet holds no reading.
	firstPointIndex: number
	lastPointIndex: number
}

interface IndexRange {
	start: number
	end: number
}

function timeOf(points: ReadonlyArray<TripPoint>, index: number): number {
	return (points[index] as TripPoint).capturedAt.getTime()
}

function distanceBetween(points: ReadonlyArray<TripPoint>, a: number, b: number): number {
	return haversineDistanceMeters(points[a] as TripPoint, points[b] as TripPoint)
}

// A stop: the Moyen stays within TRIP_STOP_RADIUS_METERS of where it arrived for
// TRIP_STOP_MIN_DURATION_MS or more. Two readings that far apart in time and that close
// in space also make one: a still phone may stop sending.
export function detectTripStops(points: ReadonlyArray<TripPoint>): IndexRange[] {
	const stops: IndexRange[] = []
	let i = 0
	while (i < points.length) {
		let j = i
		while (j + 1 < points.length && distanceBetween(points, i, j + 1) < TRIP_STOP_RADIUS_METERS) {
			j++
		}
		if (j > i && timeOf(points, j) - timeOf(points, i) >= TRIP_STOP_MIN_DURATION_MS) {
			stops.push({ start: i, end: j })
			i = j + 1
		} else {
			i++
		}
	}
	return stops
}

// A gap: two consecutive readings TRIP_GAP_MIN_DURATION_MS or more apart and
// TRIP_STOP_RADIUS_METERS or more apart, outside a stop. `start` is the reading before.
export function detectTripGaps(
	points: ReadonlyArray<TripPoint>,
	stops: ReadonlyArray<IndexRange>,
): IndexRange[] {
	const gaps: IndexRange[] = []
	for (let k = 0; k + 1 < points.length; k++) {
		if (stops.some((stop) => k >= stop.start && k + 1 <= stop.end)) continue
		const longEnough = timeOf(points, k + 1) - timeOf(points, k) >= TRIP_GAP_MIN_DURATION_MS
		if (longEnough && distanceBetween(points, k, k + 1) >= TRIP_STOP_RADIUS_METERS) {
			gaps.push({ start: k, end: k + 1 })
		}
	}
	return gaps
}

// Sum of the segments, minus GPS jitter (a reading within TRIP_GPS_JITTER_METERS of the
// last point kept) and minus the gaps (the Moyen was not seen there).
export function tripDistanceMeters(
	points: ReadonlyArray<TripPoint>,
	range: IndexRange,
	gaps: ReadonlyArray<IndexRange>,
): number {
	if (range.start < 0) return 0
	const gapStarts = new Set(gaps.map((gap) => gap.start))
	let total = 0
	let anchor = range.start
	for (let k = range.start + 1; k <= range.end; k++) {
		if (gapStarts.has(k - 1)) {
			anchor = k
			continue
		}
		const step = distanceBetween(points, anchor, k)
		if (step >= TRIP_GPS_JITTER_METERS) {
			total += step
			anchor = k
		}
	}
	return total
}

// First and last reading inside [from, to], or -1/-1.
function rangeWithin(points: ReadonlyArray<TripPoint>, from: number, to: number): IndexRange {
	let start = -1
	let end = -1
	for (let k = 0; k < points.length; k++) {
		const t = timeOf(points, k)
		if (t < from) continue
		if (t > to) break
		if (start < 0) start = k
		end = k
	}
	return { start, end }
}

interface SplitContext {
	points: ReadonlyArray<TripPoint>
	stops: IndexRange[]
	gaps: IndexRange[]
	pauses: ReadonlyArray<TripPause>
	now: number
}

function gapsWithin(ctx: SplitContext, range: IndexRange): TripGap[] {
	if (range.start < 0) return []
	return ctx.gaps
		.filter((gap) => gap.start >= range.start && gap.end <= range.end)
		.map((gap) => ({
			startedAt: (ctx.points[gap.start] as TripPoint).capturedAt,
			endedAt: (ctx.points[gap.end] as TripPoint).capturedAt,
			distanceMeters: distanceBetween(ctx.points, gap.start, gap.end),
		}))
}

function stopsWithin(ctx: SplitContext, range: IndexRange): TripStop[] {
	if (range.start < 0) return []
	return ctx.stops
		.filter((stop) => stop.start >= range.start && stop.start <= range.end)
		.map((stop) => {
			const members = ctx.points.slice(stop.start, stop.end + 1)
			return {
				startedAt: (ctx.points[stop.start] as TripPoint).capturedAt,
				durationMs: timeOf(ctx.points, stop.end) - timeOf(ctx.points, stop.start),
				lat: members.reduce((sum, p) => sum + p.lat, 0) / members.length,
				lon: members.reduce((sum, p) => sum + p.lon, 0) / members.length,
			}
		})
}

// One Dépêche, one Trajet, from its start to the arrival, otherwise its end, otherwise
// now. Its stops are listed; neither they nor its gaps cut it.
function dispatchTrip(ctx: SplitContext, dispatch: TripDispatch): Trip {
	const closedAt = dispatch.arrivedAt ?? dispatch.endedAt
	const range = rangeWithin(
		ctx.points,
		dispatch.startedAt.getTime(),
		closedAt ? closedAt.getTime() : ctx.now,
	)
	return {
		id: dispatch.id,
		dispatchId: dispatch.id,
		startedAt: dispatch.startedAt,
		endedAt: closedAt,
		distanceMeters: tripDistanceMeters(ctx.points, range, ctx.gaps),
		stops: stopsWithin(ctx, range),
		gaps: gapsWithin(ctx, range),
		firstPointIndex: range.start,
		lastPointIndex: range.end,
	}
}

function pausedBetween(ctx: SplitContext, from: number, to: number): boolean {
	return ctx.pauses.some(
		(pause) => pause.start.getTime() <= to && (pause.end === null || pause.end.getTime() > from),
	)
}

// Whether the undispatched Trajet holding reading `prev` must end before reading `next`:
// a Pause between them, or a gap longer than TRIP_GAP_ENDS_TRIP_MS.
function cutsBetween(ctx: SplitContext, prev: number, next: number): boolean {
	const from = timeOf(ctx.points, prev)
	const to = timeOf(ctx.points, next)
	return to - from > TRIP_GAP_ENDS_TRIP_MS || pausedBetween(ctx, from, to)
}

// The last undispatched Trajet is in progress while the Moyen keeps reporting and is not
// in Pause. Silent for TRIP_STOP_MIN_DURATION_MS, it may be stopped: the Trajet ends at
// its last reading.
function isOngoing(ctx: SplitContext, range: IndexRange): boolean {
	if (range.end !== ctx.points.length - 1) return false
	const last = timeOf(ctx.points, range.end)
	return ctx.now - last < TRIP_STOP_MIN_DURATION_MS && !pausedBetween(ctx, last, ctx.now)
}

function undispatchedTrip(ctx: SplitContext, range: IndexRange, ongoing: boolean): Trip {
	const startedAt = (ctx.points[range.start] as TripPoint).capturedAt
	return {
		id: startedAt.toISOString(),
		dispatchId: null,
		startedAt,
		endedAt: ongoing ? null : (ctx.points[range.end] as TripPoint).capturedAt,
		distanceMeters: tripDistanceMeters(ctx.points, range, ctx.gaps),
		stops: [],
		gaps: gapsWithin(ctx, range),
		firstPointIndex: range.start,
		lastPointIndex: range.end,
	}
}

// The readings strictly inside a stop: they belong to no undispatched Trajet.
function stopInteriors(stops: ReadonlyArray<IndexRange>): Set<number> {
	const interior = new Set<number>()
	for (const stop of stops) for (let k = stop.start + 1; k < stop.end; k++) interior.add(k)
	return interior
}

// Outside the Dépêches: a Trajet starts when the Moyen leaves a stop and ends where the
// next stop begins. A Pause, a Dépêche or a gap over TRIP_GAP_ENDS_TRIP_MS also ends it.
function undispatchedRanges(ctx: SplitContext, inDispatch: boolean[]): IndexRange[] {
	const stopStarts = new Set(ctx.stops.map((stop) => stop.start))
	const interior = stopInteriors(ctx.stops)
	const ranges: IndexRange[] = []
	let run: IndexRange | null = null
	const close = () => {
		if (run) ranges.push(run)
		run = null
	}
	for (let k = 0; k < ctx.points.length; k++) {
		if (inDispatch[k]) close()
		if (inDispatch[k] || interior.has(k)) continue
		if (run && cutsBetween(ctx, run.end, k)) close()
		run = run ? { start: run.start, end: k } : { start: k, end: k }
		if (stopStarts.has(k)) close()
	}
	close()
	return ranges
}

function dispatchMembership(ctx: SplitContext, dispatchTrips: ReadonlyArray<Trip>): boolean[] {
	const inDispatch = new Array<boolean>(ctx.points.length).fill(false)
	for (const trip of dispatchTrips) {
		for (let k = trip.firstPointIndex; k >= 0 && k <= trip.lastPointIndex; k++) inDispatch[k] = true
	}
	return inDispatch
}

// The Trajets of one Moyen, most recent first. `points` sorted by `capturedAt` ascending.
export function splitTrips(params: {
	points: ReadonlyArray<TripPoint>
	dispatches: ReadonlyArray<TripDispatch>
	pauses: ReadonlyArray<TripPause>
	now?: Date
}): Trip[] {
	const stops = detectTripStops(params.points)
	const ctx: SplitContext = {
		points: params.points,
		stops,
		gaps: detectTripGaps(params.points, stops),
		pauses: params.pauses,
		now: (params.now ?? new Date()).getTime(),
	}
	const dispatchTrips = params.dispatches.map((dispatch) => dispatchTrip(ctx, dispatch))
	const inDispatch = dispatchMembership(ctx, dispatchTrips)
	const ranges = undispatchedRanges(ctx, inDispatch)
	const lastRange = ranges.at(-1)
	const others = ranges
		.map((range) => undispatchedTrip(ctx, range, range === lastRange && isOngoing(ctx, range)))
		.filter((trip) => trip.distanceMeters >= TRIP_MIN_UNDISPATCHED_DISTANCE_METERS)
	return [...dispatchTrips, ...others].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
}

// The readings of a Trajet cut at its gaps, at most `maxPoints` in all: each piece keeps
// its first and last reading, the rest is thinned evenly.
export function tripPath(
	points: ReadonlyArray<TripPoint>,
	trip: Pick<Trip, 'firstPointIndex' | 'lastPointIndex' | 'gaps'>,
	maxPoints: number,
): Array<Array<[number, number]>> {
	if (trip.firstPointIndex < 0) return []
	const slice = points.slice(trip.firstPointIndex, trip.lastPointIndex + 1)
	const gapStarts = new Set(trip.gaps.map((gap) => gap.startedAt.getTime()))
	// Each piece may add its first and last reading on top of the evenly spaced ones.
	const budget = Math.max(1, maxPoints - 2 * (trip.gaps.length + 1))
	const stride = Math.max(1, Math.ceil(slice.length / budget))
	const pieces: Array<Array<[number, number]>> = [[]]
	slice.forEach((point, k) => {
		const piece = pieces.at(-1) as Array<[number, number]>
		const isLast = k === slice.length - 1 || gapStarts.has(point.capturedAt.getTime())
		if (piece.length === 0 || isLast || k % stride === 0) piece.push([point.lon, point.lat])
		if (gapStarts.has(point.capturedAt.getTime()) && k < slice.length - 1) pieces.push([])
	})
	return pieces.filter((piece) => piece.length > 0)
}
