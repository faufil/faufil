// For a contributor gone silent, whether it was apart from the others
// when it fell silent, which decides whether it keeps its place.
import { db, eq, trackers } from '@faufil/db'
import {
	type CrewApartnessLookup,
	type CrewReading,
	type MutedCrewReading,
	mutedCrewReadings,
	wasApartFromOthers,
} from '@faufil/domain'

import type { Contributor } from './asset-position-contributors'
import { loadReadingsAround } from './contributor-readings'

// The answer does not change while the contributor stays silent, so it is kept here,
// by Moyen, contributor and reading: a crew with a silent member costs its extra
// queries once, not per reading.
const apartnessByReading = new Map<string, boolean>()
const APARTNESS_ENTRIES_MAX = 10_000

function apartnessKey(assetId: string, contributorKey: string, reading: CrewReading): string {
	return `${assetId}|${contributorKey}|${reading.capturedAt.getTime()}`
}

function rememberApartness(key: string, apart: boolean) {
	if (apartnessByReading.size >= APARTNESS_ENTRIES_MAX) {
		const oldest = apartnessByReading.keys().next().value
		if (oldest !== undefined) apartnessByReading.delete(oldest)
	}
	apartnessByReading.set(key, apart)
}

// A Tracker whose binding has ended never keeps its place. Read each time it
// is silent rather than kept, since the binding can end during the silence.
async function bindingHasEnded(trackerId: string): Promise<boolean> {
	const [tracker] = await db
		.select({ endedAt: trackers.endedAt })
		.from(trackers)
		.where(eq(trackers.id, trackerId))
	return !tracker || tracker.endedAt !== null
}

async function apartnessOf(
	assetId: string,
	contributors: ReadonlyArray<Contributor>,
	muted: MutedCrewReading,
): Promise<boolean> {
	const contributor = contributors.find((c) => c.key === muted.key)
	if (contributor?.trackerId && (await bindingHasEnded(contributor.trackerId))) return false

	const key = apartnessKey(assetId, muted.key, muted.reading)
	const known = apartnessByReading.get(key)
	if (known !== undefined) return known

	const others = contributors.filter((c) => c.key !== muted.key)
	const around = await Promise.all(
		others.map((other) => loadReadingsAround(assetId, other, muted.reading.capturedAt)),
	)
	const apart = wasApartFromOthers(muted.reading, around)
	rememberApartness(key, apart)
	return apart
}

// The verdicts `computeCrewPosition` needs at `judgedAt`, loaded or recalled, then
// handed over as a lookup that also serves the batch's history points. No query when
// nobody is silent.
export async function resolveCrewApartness(
	assetId: string,
	contributors: ReadonlyArray<Contributor>,
	judgedAt: Date,
): Promise<CrewApartnessLookup> {
	const resolved = new Map<string, boolean>()
	for (const muted of mutedCrewReadings(contributors, judgedAt)) {
		const apart = await apartnessOf(assetId, contributors, muted)
		resolved.set(apartnessKey(assetId, muted.key, muted.reading), apart)
	}
	return (contributorKey, reading) => {
		const key = apartnessKey(assetId, contributorKey, reading)
		return resolved.get(key) ?? apartnessByReading.get(key)
	}
}
