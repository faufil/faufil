import { TRIP_STOP_POI_RADIUS_METERS, haversineDistanceMeters } from '@faufil/domain'

import type { RouterOutputs } from '@/lib/trpc'

// The « Trajets » tab, pure: the days it reads, the lines of a Trajet's
// detail and what the map draws. No tRPC transformer: the server's dates arrive as strings.

type RawTrip = RouterOutputs['assetSheet']['listTrips']['trips'][number]
type LonLat = [number, number]

export interface TripView {
	id: string
	dispatched: boolean
	startedAt: Date
	endedAt: Date | null
	destinationName: string | null
	distanceMeters: number
	stops: { startedAt: Date; durationSeconds: number; poiName: string | null; at: LonLat }[]
	gaps: { startedAt: Date; endedAt: Date }[]
	planned: { distanceMeters: number | null; durationSeconds: number | null } | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DAY_MS = 24 * 60 * 60 * 1000

export function toTripView(trip: RawTrip): TripView {
	return {
		id: trip.id,
		// A Dépêche's Trajet carries its id; any other, its departure instant.
		dispatched: UUID.test(trip.id),
		startedAt: new Date(trip.startedAt),
		endedAt: trip.endedAt ? new Date(trip.endedAt) : null,
		destinationName: trip.destination?.name ?? null,
		distanceMeters: trip.distanceMeters,
		stops: trip.stops.map((stop) => ({
			startedAt: new Date(stop.startedAt),
			durationSeconds: stop.durationSeconds,
			poiName: stop.poi?.name ?? null,
			at: [stop.lon, stop.lat] as LonLat,
		})),
		gaps: trip.gaps.map((gap) => ({
			startedAt: new Date(gap.startedAt),
			endedAt: new Date(gap.endedAt),
		})),
		planned: trip.planned,
	}
}

export interface TripDay {
	since: Date
	until: Date
}

// Local calendar days, the most recent first, from the day of `anchor`. The server takes 24
// hours at most: a 25-hour day (clocks going back) loses its first hour.
export function tripDays(anchor: Date, count: number): TripDay[] {
	const days: TripDay[] = []
	for (let k = 0; k < count; k++) {
		const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - k)
		const next = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - k + 1)
		days.push({ since: new Date(Math.max(start.getTime(), next.getTime() - DAY_MS)), until: next })
	}
	return days
}

export interface NamedPlace {
	name: string
	lat: number | null
	lon: number | null
}

// The name of the POI within the stop radius of a point, as the server names a stop.
export function placeNear(places: ReadonlyArray<NamedPlace>, at: LonLat | undefined) {
	if (!at) return null
	let best: { name: string; distance: number } | null = null
	for (const place of places) {
		if (place.lat === null || place.lon === null) continue
		const distance = haversineDistanceMeters(
			{ lat: place.lat, lon: place.lon },
			{ lat: at[1], lon: at[0] },
		)
		if (distance < TRIP_STOP_POI_RADIUS_METERS && (!best || distance < best.distance)) {
			best = { name: place.name, distance }
		}
	}
	return best?.name ?? null
}

export type TimelineEntry =
	| { kind: 'departure' | 'arrival'; at: Date; name: string | null }
	| { kind: 'current'; at: Date | null }
	| { kind: 'stop'; at: Date; name: string | null; durationSeconds: number }
	| { kind: 'gap'; at: Date; durationSeconds: number }

// Departure, stops and gaps in time order, then the arrival, or the position for a Trajet
// still in progress.
export function tripTimeline(
	trip: TripView,
	path: LonLat[][],
	places: ReadonlyArray<NamedPlace>,
	currentAt: Date | null,
): TimelineEntry[] {
	const middle: TimelineEntry[] = [
		...trip.stops.map((stop) => ({
			kind: 'stop' as const,
			at: stop.startedAt,
			name: stop.poiName,
			durationSeconds: stop.durationSeconds,
		})),
		...trip.gaps.map((gap) => ({
			kind: 'gap' as const,
			at: gap.startedAt,
			durationSeconds: Math.round((gap.endedAt.getTime() - gap.startedAt.getTime()) / 1000),
		})),
	].sort((a, b) => a.at.getTime() - b.at.getTime())
	const first = path[0]?.[0]
	const last = path.at(-1)?.at(-1)
	const end: TimelineEntry = trip.endedAt
		? { kind: 'arrival', at: trip.endedAt, name: trip.destinationName ?? placeNear(places, last) }
		: { kind: 'current', at: currentAt }
	return [{ kind: 'departure', at: trip.startedAt, name: placeNear(places, first) }, ...middle, end]
}

export interface TripMark {
	lon: number
	lat: number
	label: string
}

// One Trajet as the map draws it: solid pieces, a dotted line over each gap, the planned
// itinerary under them, and the labelled departure, stops and arrival.
export interface TripDrawing {
	// The status colour: En route for a Dépêche, Disponible otherwise.
	color: string
	pieces: LonLat[][]
	planned: LonLat[] | null
	marks: TripMark[]
}

export function gapLines(pieces: LonLat[][]): LonLat[][] {
	const lines: LonLat[][] = []
	for (let k = 0; k + 1 < pieces.length; k++) {
		const from = pieces[k]?.at(-1)
		const to = pieces[k + 1]?.[0]
		if (from && to) lines.push([from, to])
	}
	return lines
}

// A live reading appended to a Trajet in progress, unless it is already the last point.
export function extendPath(pieces: LonLat[][], tail: LonLat[]): LonLat[][] {
	if (tail.length === 0 || pieces.length === 0) return pieces
	const last = pieces.at(-1) as LonLat[]
	return [...pieces.slice(0, -1), [...last, ...tail]]
}

export function tripBounds(drawings: ReadonlyArray<TripDrawing>): [LonLat, LonLat] | null {
	const points = drawings.flatMap((drawing) => drawing.pieces.flat())
	if (points.length === 0) return null
	const lons = points.map((point) => point[0])
	const lats = points.map((point) => point[1])
	return [
		[Math.min(...lons), Math.min(...lats)],
		[Math.max(...lons), Math.max(...lats)],
	]
}
