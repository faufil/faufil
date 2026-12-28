// The position of a Moyen fed by several phones or Trackers: where each
// contributor is (its place), whether the crew is gathered or dispersed, and the one
// point the Moyen shows. Pure: the server (`recomputeAssetPosition`) loads the readings
// and decides what to keep in memory, this decides what they mean.
import { haversineDistanceMeters } from './geo'
import { STALE_AFTER_MS } from './presence'

// Two readings closer than this, on top of their accuracies and the
// distance the faster could cover between them, are taken as the same place.
export const CREW_SEPARATION_MARGIN_METERS = 50
// The speed assumed for a reading that carries none: a brisk walk.
export const CREW_UNKNOWN_SPEED_METERS_PER_SECOND = 1.5
// A contributor is muted when its reading is this far from the judged
// instant. Same 2 minutes as the Fraîcheur threshold.
export const CREW_MUTED_AFTER_MS = STALE_AFTER_MS
// How long a muted contributor that was apart keeps its place.
export const CREW_MUTED_PLACE_MAX_MS = 30 * 60 * 1000

export interface CrewReading {
	lat: number
	lon: number
	accuracy: number
	heading: number | null
	speed: number | null
	capturedAt: Date
}

export interface CrewContributor {
	// Stable identity of the person or Tracker (`user:<id>`, `tracker:<id>`).
	key: string
	// Its recent readings, in any order.
	readings: ReadonlyArray<CrewReading>
}

// A muted contributor's last reading, whose apartness decides whether it keeps its place.
export interface MutedCrewReading {
	key: string
	reading: CrewReading
}

// A verdict already known for a muted contributor's reading. Undefined: not known.
export type CrewApartnessLookup = (key: string, reading: CrewReading) => boolean | undefined

export interface CrewPlace {
	key: string
	reading: CrewReading
	muted: boolean
}

export interface CrewPosition {
	places: Array<CrewPlace>
	dispersed: boolean
	lat: number
	lon: number
	accuracy: number
	// Null when dispersed.
	heading: number | null
	speed: number | null
	lastCapturedAt: Date
}

export interface CrewPositionOptions {
	// Kept by the server while the contributor stays silent; when it gives nothing, the
	// verdict is computed from `readings`.
	apartAtLastReading?: CrewApartnessLookup
}

function speedOf(reading: CrewReading): number {
	return reading.speed ?? CREW_UNKNOWN_SPEED_METERS_PER_SECOND
}

function gapSeconds(a: Date, b: Date): number {
	return Math.abs(a.getTime() - b.getTime()) / 1000
}

// Apart beyond the margin, both accuracies and the ground the faster one covers.
export function areSeparated(a: CrewReading, b: CrewReading): boolean {
	const threshold =
		CREW_SEPARATION_MARGIN_METERS +
		a.accuracy +
		b.accuracy +
		Math.max(speedOf(a), speedOf(b)) * gapSeconds(a.capturedAt, b.capturedAt)
	return haversineDistanceMeters(a, b) > threshold
}

// The reading nearest `at` in time, on either side. A tie keeps the later one.
function closestReading(readings: ReadonlyArray<CrewReading>, at: Date): CrewReading | undefined {
	let best: CrewReading | undefined
	let bestGap = Number.POSITIVE_INFINITY
	for (const reading of readings) {
		const gap = Math.abs(reading.capturedAt.getTime() - at.getTime())
		if (gap < bestGap || (gap === bestGap && best && reading.capturedAt > best.capturedAt)) {
			best = reading
			bestGap = gap
		}
	}
	return best
}

// Whether `reading` was separated from every other contributor, each
// taken at its reading nearest in time. False when there is no one to compare with.
export function wasApartFromOthers(
	reading: CrewReading,
	others: ReadonlyArray<ReadonlyArray<CrewReading>>,
): boolean {
	let compared = 0
	for (const readings of others) {
		const near = closestReading(readings, reading.capturedAt)
		if (!near) continue
		compared += 1
		if (!areSeparated(reading, near)) return false
	}
	return compared > 0
}

// The instant the current position is judged at: the Moyen's most recent reading,
// not the server clock. Undefined when there is no reading at all.
export function latestCrewReadingAt(
	contributors: ReadonlyArray<CrewContributor>,
): Date | undefined {
	let latest: Date | undefined
	for (const contributor of contributors) {
		for (const reading of contributor.readings) {
			if (!latest || reading.capturedAt > latest) latest = reading.capturedAt
		}
	}
	return latest
}

type Standing =
	| { kind: 'live'; reading: CrewReading }
	| { kind: 'muted'; reading: CrewReading }
	| { kind: 'out' }

// Where a contributor stands at `judgedAt`, before asking whether a muted one was
// apart. A reading more than 2 minutes *after* `judgedAt` (a history point older than
// its first reading) is not silence, so it never keeps a place.
function standingAt(contributor: CrewContributor, judgedAt: Date): Standing {
	const reading = closestReading(contributor.readings, judgedAt)
	if (!reading) return { kind: 'out' }
	const age = judgedAt.getTime() - reading.capturedAt.getTime()
	if (Math.abs(age) <= CREW_MUTED_AFTER_MS) return { kind: 'live', reading }
	if (age < 0 || age > CREW_MUTED_PLACE_MAX_MS) return { kind: 'out' }
	return { kind: 'muted', reading }
}

// The muted contributors whose apartness decides whether they keep their place at
// `judgedAt`. The server asks this to know which verdicts to look up or load.
export function mutedCrewReadings(
	contributors: ReadonlyArray<CrewContributor>,
	judgedAt: Date,
): Array<MutedCrewReading> {
	const muted: Array<MutedCrewReading> = []
	for (const contributor of contributors) {
		const standing = standingAt(contributor, judgedAt)
		if (standing.kind === 'muted') muted.push({ key: contributor.key, reading: standing.reading })
	}
	return muted
}

function placesAt(
	contributors: ReadonlyArray<CrewContributor>,
	judgedAt: Date,
	options: CrewPositionOptions | undefined,
): Array<CrewPlace> {
	const places: Array<CrewPlace> = []
	for (const contributor of contributors) {
		const standing = standingAt(contributor, judgedAt)
		if (standing.kind === 'out') continue
		if (standing.kind === 'live') {
			places.push({ key: contributor.key, reading: standing.reading, muted: false })
			continue
		}
		const apart =
			options?.apartAtLastReading?.(contributor.key, standing.reading) ??
			wasApartFromOthers(
				standing.reading,
				contributors.filter((other) => other !== contributor).map((other) => other.readings),
			)
		if (apart) places.push({ key: contributor.key, reading: standing.reading, muted: true })
	}
	return places
}

function isDispersed(places: ReadonlyArray<CrewPlace>): boolean {
	for (let i = 0; i < places.length; i += 1) {
		for (let j = i + 1; j < places.length; j += 1) {
			if (areSeparated(places[i].reading, places[j].reading)) return true
		}
	}
	return false
}

function mostRecent(places: ReadonlyArray<CrewPlace>): CrewReading {
	return places.reduce(
		(latest, place) => (place.reading.capturedAt > latest.capturedAt ? place.reading : latest),
		places[0].reading,
	)
}

// (gathered) and §4 (dispersed: every place at the same weight).
function weightedCentre(
	places: ReadonlyArray<CrewPlace>,
	weightOf: (reading: CrewReading) => number,
): { lat: number; lon: number } {
	let weightSum = 0
	let latSum = 0
	let lonSum = 0
	for (const { reading } of places) {
		const weight = weightOf(reading)
		weightSum += weight
		latSum += reading.lat * weight
		lonSum += reading.lon * weight
	}
	return { lat: latSum / weightSum, lon: lonSum / weightSum }
}

// The Moyen at `judgedAt`. Null when no contributor has a reading that counts then.
export function computeCrewPosition(
	contributors: ReadonlyArray<CrewContributor>,
	judgedAt: Date,
	options?: CrewPositionOptions,
): CrewPosition | null {
	const places = placesAt(contributors, judgedAt, options)
	if (places.length === 0) return null

	const latest = mostRecent(places)
	const accuracy = Math.min(...places.map((place) => place.reading.accuracy))

	// A single place is returned as is: going through the weighted sum would not give
	// back the reading bit for bit (`48.7` comes out as `48.70000000000001`).
	if (places.length === 1) {
		const [only] = places
		return {
			places,
			dispersed: false,
			lat: only.reading.lat,
			lon: only.reading.lon,
			accuracy: only.reading.accuracy,
			heading: only.reading.heading,
			speed: only.reading.speed,
			lastCapturedAt: only.reading.capturedAt,
		}
	}

	const dispersed = isDispersed(places)
	const centre = dispersed
		? weightedCentre(places, () => 1)
		: weightedCentre(
				places,
				(reading) =>
					1 / (reading.accuracy + speedOf(reading) * gapSeconds(judgedAt, reading.capturedAt)),
			)
	return {
		places,
		dispersed,
		lat: centre.lat,
		lon: centre.lon,
		accuracy,
		// Never averaged: the most recent reading's, and none when dispersed.
		heading: dispersed ? null : latest.heading,
		speed: dispersed ? null : latest.speed,
		lastCapturedAt: latest.capturedAt,
	}
}
