// Reading queries behind `loadAssetContributors` and `resolveCrewApartness`: a
// contributor's recent readings, and the two that frame a given instant.
import { type SQL, and, asc, db, desc, eq, gte, lte, positions } from '@faufil/db'
import type { CrewReading } from '@faufil/domain'

export type PositionSample = CrewReading

export interface ContributorSource {
	userId: string | null
	trackerId: string | null
}

// The span of readings a recompute needs from each contributor: the batch's span with
// 2 minutes on each side. `until` is left open while the batch is live.
export interface ReadingsWindow {
	since: Date
	until?: Date
}

// Most readings kept per contributor for one recompute, the most recent first. A phone
// moving fast can send several readings a second, so the limit may cover only the last
// minutes of the window; the age weighting makes the older readings count little anyway.
const READINGS_PER_CONTRIBUTOR_MAX = 500

const READING_COLUMNS = {
	lat: positions.lat,
	lon: positions.lon,
	accuracy: positions.accuracy,
	heading: positions.heading,
	speed: positions.speed,
	capturedAt: positions.capturedAt,
}

function sourceFilter(assetId: string, source: ContributorSource) {
	const bySource = source.userId
		? eq(positions.userId, source.userId)
		: eq(positions.trackerId, source.trackerId ?? '')
	return and(bySource, eq(positions.assetId, assetId))
}

async function latestReading(filter: SQL | undefined): Promise<Array<PositionSample>> {
	return db
		.select(READING_COLUMNS)
		.from(positions)
		.where(filter)
		.orderBy(desc(positions.capturedAt))
		.limit(1)
}

// The contributor's readings inside `window`, newest first, plus its latest reading,
// which the current position is judged from. Without a window, the latest alone. One
// query per contributor while it keeps sending; a second one when it
// is silent, or for a lot sent late (`until` set).
export async function loadReadings(
	assetId: string,
	source: ContributorSource,
	window: ReadingsWindow | undefined,
): Promise<Array<PositionSample>> {
	const filter = sourceFilter(assetId, source)
	if (!window) return latestReading(filter)
	const inWindow = await db
		.select(READING_COLUMNS)
		.from(positions)
		.where(
			and(
				filter,
				gte(positions.capturedAt, window.since),
				window.until ? lte(positions.capturedAt, window.until) : undefined,
			),
		)
		.orderBy(desc(positions.capturedAt))
		.limit(READINGS_PER_CONTRIBUTOR_MAX)
	if (inWindow.length > 0 && !window.until) return inWindow
	const [latest] = await latestReading(filter)
	if (!latest) return inWindow
	const known = inWindow.some((r) => r.capturedAt.getTime() === latest.capturedAt.getTime())
	return known ? inWindow : [latest, ...inWindow]
}

// The other contributor's two readings that frame `at` in time.
export async function loadReadingsAround(
	assetId: string,
	contributor: ContributorSource,
	at: Date,
): Promise<Array<PositionSample>> {
	const filter = sourceFilter(assetId, contributor)
	const side = async (bound: SQL | undefined, order: SQL) =>
		db.select(READING_COLUMNS).from(positions).where(and(filter, bound)).orderBy(order).limit(1)
	const [before, after] = await Promise.all([
		side(lte(positions.capturedAt, at), desc(positions.capturedAt)),
		side(gte(positions.capturedAt, at), asc(positions.capturedAt)),
	])
	return [...before, ...after]
}
