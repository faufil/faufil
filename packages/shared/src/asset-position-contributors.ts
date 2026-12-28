// The readings `recomputeAssetPosition` (realtime.ts) judges the Moyen from: the recent
// readings of each currently-assigned User and of each Tracker that fed it recently.
import { and, assignments, db, eq, gte, isNotNull, isNull, positions } from '@faufil/db'
import type { CrewContributor } from '@faufil/domain'

import {
	type ContributorSource,
	type PositionSample,
	type ReadingsWindow,
	loadReadings,
} from './contributor-readings'

export type { PositionSample } from './contributor-readings'

// How far back `recomputeAssetPosition` looks for a Tracker that has ever fed
// this Asset. Without this bound, a Tracker binding that ended (its `endedAt`,
// or a `fake` Tracker from an earlier run of a long-lived TRAINING Operation) stays a
// "contributor" forever, and the query fetching it costs as much as the Asset's whole
// history, since there is no retention sweep yet to age it out.
//
// Much larger than `STALE_AFTER_MS`: a still-bound Tracker can go quiet for longer than
// 2 minutes (a six-minute blackout was seen in the field on 11/08/2026), and
// equal to how long a silent contributor that was apart keeps its place.
export const TRACKER_CONTRIBUTOR_LOOKBACK_MS = 30 * 60 * 1000

export interface Contributor extends CrewContributor, ContributorSource {
	readings: Array<PositionSample>
}

function contributorOf(source: ContributorSource, readings: Array<PositionSample>): Contributor {
	const key = source.userId ? `user:${source.userId}` : `tracker:${source.trackerId}`
	return { key, userId: source.userId, trackerId: source.trackerId, readings }
}

export async function loadAssetContributors(
	assetId: string,
	operationId: string,
	now: Date,
	options?: { window?: ReadingsWindow },
): Promise<Array<Contributor>> {
	const window = options?.window
	const activeAssignments = await db
		.select()
		.from(assignments)
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.assetId, assetId),
				isNull(assignments.endedAt),
			),
		)

	const contributors: Array<Contributor> = []
	for (const assignment of activeAssignments) {
		// An anonymized assignment (userId NULL) contributes no readings: its
		// positions were anonymized in the same sweep and no longer resolve to a User.
		if (assignment.userId === null) continue
		const source = { userId: assignment.userId, trackerId: null }
		const readings = await loadReadings(assetId, source, window)
		if (readings.length > 0) contributors.push(contributorOf(source, readings))
	}

	// An Asset can also be fed by non-User Trackers (a fake Moyen, a device)
	// that have no Assignment, so the contributor set keys on the Asset, not on
	// `userId`. Bounded to `TRACKER_CONTRIBUTOR_LOOKBACK_MS`, so this query's
	// cost stays constant rather than growing with the Asset's whole history.
	const trackerIdRows = await db
		.selectDistinct({ trackerId: positions.trackerId })
		.from(positions)
		.where(
			and(
				eq(positions.assetId, assetId),
				isNotNull(positions.trackerId),
				gte(positions.capturedAt, new Date(now.getTime() - TRACKER_CONTRIBUTOR_LOOKBACK_MS)),
			),
		)
	for (const { trackerId } of trackerIdRows) {
		if (!trackerId) continue
		const source = { userId: null, trackerId }
		const readings = await loadReadings(assetId, source, window)
		if (readings.length > 0) contributors.push(contributorOf(source, readings))
	}
	return contributors
}
