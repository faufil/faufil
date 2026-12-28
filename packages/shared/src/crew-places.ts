// -§6: the places of a dispersed crew, named, as the App Coordination
// draws them. Read from `positions` at each recompute and at each `listCurrent`, never
// stored.
import { db, inArray, trackers, users } from '@faufil/db'
import {
	type AssetCrewPlace,
	type CrewPosition,
	computeCrewPosition,
	latestCrewReadingAt,
} from '@faufil/domain'

import { type Contributor, loadAssetContributors } from './asset-position-contributors'
import { resolveCrewApartness } from './crew-apartness'

async function namesOf(contributors: ReadonlyArray<Contributor>): Promise<Map<string, string>> {
	const userIds = contributors.flatMap((c) => (c.userId ? [c.userId] : []))
	const trackerIds = contributors.flatMap((c) => (c.trackerId ? [c.trackerId] : []))
	const [userRows, trackerRows] = await Promise.all([
		userIds.length > 0
			? db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds))
			: [],
		trackerIds.length > 0
			? db
					.select({ id: trackers.id, name: trackers.label })
					.from(trackers)
					.where(inArray(trackers.id, trackerIds))
			: [],
	])
	return new Map([
		...userRows.map((row) => [`user:${row.id}`, row.name] as const),
		...trackerRows.map((row) => [`tracker:${row.id}`, row.name] as const),
	])
}

// The places of `current`, empty while the crew is gathered: a gathered crew shows one
// marker.
export async function crewPlacesOf(
	current: CrewPosition,
	contributors: ReadonlyArray<Contributor>,
): Promise<Array<AssetCrewPlace>> {
	if (!current.dispersed) return []
	const placed = contributors.filter((c) => current.places.some((p) => p.key === c.key))
	const names = await namesOf(placed)
	const trackerKeys = new Set(placed.filter((c) => c.trackerId).map((c) => c.key))
	return current.places.map((place) => ({
		key: place.key,
		kind: trackerKeys.has(place.key) ? 'tracker' : 'user',
		name: names.get(place.key) ?? null,
		lat: place.reading.lat,
		lon: place.reading.lon,
		capturedAt: place.reading.capturedAt,
		muted: place.muted,
	}))
}

// The same places, judged again from `positions` for a reader that did not get them from
// the recompute (the first load of the map).
export async function loadCrewPlaces(
	assetId: string,
	operationId: string,
	now: Date = new Date(),
): Promise<Array<AssetCrewPlace>> {
	const contributors = await loadAssetContributors(assetId, operationId, now)
	if (contributors.length < 2) return []
	const judgedAt = latestCrewReadingAt(contributors)
	if (!judgedAt) return []
	const apartAtLastReading = await resolveCrewApartness(assetId, contributors, judgedAt)
	const current = computeCrewPosition(contributors, judgedAt, { apartAtLastReading })
	return current ? crewPlacesOf(current, contributors) : []
}

// `position.listCurrent`'s rows with their places. A manual placement (`accuracy` null)
// has no crew reading to place.
export function withCrewPlaces<Row extends { assetId: string; accuracy: number | null }>(
	rows: ReadonlyArray<Row>,
	operationId: string,
): Promise<Array<Row & { places: Array<AssetCrewPlace> }>> {
	return Promise.all(
		rows.map(async (row) => ({
			...row,
			places: row.accuracy === null ? [] : await loadCrewPlaces(row.assetId, operationId),
		})),
	)
}
