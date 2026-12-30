// Shared runtime singletons for the position pipeline. Exported as values
// from this package's barrel — same "client discipline by convention, not module
// boundary" precedent already established for `appRouter` itself (see router.ts):
// apps/command/apps/field must never import this, only apps/api does.
//
// One MQTT connection serves both directions: `routers/position.ts`'s `report`
// mutation publishes on it, and the subscription wired at the bottom of this file
// consumes it (wildcard topic) to trigger `recomputeAssetPosition`. MQTT stays
// strictly server-internal — no client (browser or phone) ever touches it.
// The consumer lives here (not apps/api) rather than requiring an
// explicit startup call, so that `packages/shared`'s own integration tests exercise the
// full report→recompute loop without needing to boot apps/api.

import { assetPositionHistory, assetPositions, assets, db, eq, lt } from '@faufil/db'
import { CREW_MUTED_AFTER_MS, computeCrewPosition, latestCrewReadingAt } from '@faufil/domain'
import { connectMqtt } from '@faufil/realtime'

import {
	type Contributor,
	type PositionSample,
	loadAssetContributors,
} from './asset-position-contributors'
import { runInBackground } from './background-task'
import type { ReadingsWindow } from './contributor-readings'
import { resolveCrewApartness } from './crew-apartness'
import { crewPlacesOf } from './crew-places'
import { crewTrailPoints } from './crew-trail-points'
import {
	recheckPoiAssignmentForDispatchedAssetDeviation,
	recheckPoiAssignmentsForMovedTarget,
} from './poi-assignment-routing'
import { emitAssetPositionUpdated } from './realtime-events'
import { checkArrivalsAndDeparturesOnRecompute } from './tour-departure'

export const mqttClient = connectMqtt()

export { TRACKER_CONTRIBUTOR_LOOKBACK_MS } from './asset-position-contributors'

// Identifies which User/Tracker a batch's readings came from — carried on
// `recomputeAssetPosition`'s `options.batch`.
interface BatchEmitter {
	emitterUserId: string | null
	emitterTrackerId: string | null
}

function isBatchEmitter(contributor: Contributor, batch: BatchEmitter): boolean {
	if (batch.emitterUserId !== null) return contributor.userId === batch.emitterUserId
	if (batch.emitterTrackerId !== null) return contributor.trackerId === batch.emitterTrackerId
	return false
}

// The batch is normally already in `positions` when the recompute reads it back; this
// makes sure each of its readings is in its emitter's set even if the read missed it.
function withBatchReadings(
	contributors: Array<Contributor>,
	batch: (BatchEmitter & { readings: Array<PositionSample> }) | undefined,
): void {
	if (!batch) return
	const emitter = contributors.find((c) => isBatchEmitter(c, batch))
	if (!emitter) return
	const known = new Set(emitter.readings.map((r) => r.capturedAt.getTime()))
	for (const reading of batch.readings) {
		if (!known.has(reading.capturedAt.getTime())) emitter.readings.push(reading)
	}
}

// The readings a recompute needs: the batch's span with 2 minutes on each side, so
// every history point finds each contributor's reading nearest to it. Left open at the
// top while the batch is live. Without a batch, each contributor's latest is enough.
function readingsWindowOf(
	readings: Array<PositionSample> | undefined,
	now: Date,
): ReadingsWindow | undefined {
	if (!readings || readings.length === 0) return undefined
	const times = readings.map((r) => r.capturedAt.getTime())
	const newest = Math.max(...times)
	const since = new Date(Math.min(...times) - CREW_MUTED_AFTER_MS)
	if (newest >= now.getTime() - CREW_MUTED_AFTER_MS) return { since }
	return { since, until: new Date(newest + CREW_MUTED_AFTER_MS) }
}

// The Moyen's position, recomputed eagerly and stored as a current-state
// projection rather than computed at read time. Deletes the projection row if the
// Asset currently has no crew (no contributors).
//
// `batch`: the readings just persisted for one emitting User/Tracker,
// one `asset_position_history` row each, every one judged at its own
// instant. Without it (direct callers, tests), one row from the current position.
//
// `now` bounds which Trackers are considered and defaults to the real clock;
// the age of a reading counts from the Moyen's latest reading, not from `now`.
export async function recomputeAssetPosition(
	assetId: string,
	operationId: string,
	options?: {
		now?: Date
		batch?: BatchEmitter & { readings: Array<PositionSample> }
	},
): Promise<void> {
	const now = options?.now ?? new Date()
	const batch = options?.batch

	const contributors = await loadAssetContributors(assetId, operationId, now, {
		window: readingsWindowOf(batch?.readings, now),
	})
	withBatchReadings(contributors, batch)
	const judgedAt = latestCrewReadingAt(contributors)

	if (!judgedAt) {
		await db.delete(assetPositions).where(eq(assetPositions.assetId, assetId))
		return
	}

	const apartAtLastReading = await resolveCrewApartness(assetId, contributors, judgedAt)
	// Never null: the contributor holding the latest reading always has a place then.
	const current = computeCrewPosition(contributors, judgedAt, { apartAtLastReading })
	if (!current) return

	const row = {
		assetId,
		operationId,
		lat: current.lat,
		lon: current.lon,
		accuracy: current.accuracy,
		heading: current.heading,
		speed: current.speed,
		lastCapturedAt: current.lastCapturedAt,
		relayedRecordId: null, // Over internet, it replaces a deposited one
	}
	// Only move the CURRENT position forward in GPS time. This recompute is
	// fire-and-forget (`recomputeAssetPosition(...).catch(...)`, no `await` in the MQTT
	// handler), so a burst of reports starts many of them concurrently and nothing
	// orders their completions. Without `setWhere`, whichever finishes last wins, and
	// an older reading could overwrite a newer one — the live marker jumping backwards
	// under exactly the catch-up load this ticket is about. Comparing `lastCapturedAt`
	// makes the write idempotent and order-independent: late arrivals are simply
	// ignored for the current position.
	const [saved] = await db
		.insert(assetPositions)
		.values(row)
		.onConflictDoUpdate({
			target: assetPositions.assetId,
			set: row,
			setWhere: lt(assetPositions.lastCapturedAt, row.lastCapturedAt),
		})
		.returning()

	// The map trail — append-only, never overwritten:
	// one row per raw reading, each judged at its own instant (`crew-trail-points.ts`).
	const trail = crewTrailPoints(
		{ assetId, operationId },
		contributors,
		current,
		batch?.readings,
		apartAtLastReading,
	)

	// Written even when the upsert above changed nothing. A reading that arrives
	// out of order is still a real point of the journey and belongs in the trail; only
	// the *current* position is order-sensitive. Making this conditional on `saved`
	// would silently drop trail points during precisely the catch-up bursts that need
	// them most. A single grouped INSERT for the whole lot, never one
	// statement per reading.
	await db.insert(assetPositionHistory).values(trail.rows)

	// The server is the arrival authority: every recompute
	// checks whether this Asset's active dispatch (if any) came within
	// ARRIVAL_PROXIMITY_METERS of its destination, and executes the arrival itself if
	// so — no phone screen needs to be open. Against every point of the batch
	// (a destination crossed mid-lot counts), and before the `saved` guard below: a lot
	// that arrives late still carries real points of the journey. Fire-and-forget like
	// the two recheck calls below; the actor is the batch's emitter, or `null` for a
	// Tracker. Then the departure from a reached POI may move the Moyen on alone.
	// While dispersed, both look at each person's reading, not the centre.
	void runInBackground('asset.check-arrivals-departures', { assetId }, () =>
		checkArrivalsAndDeparturesOnRecompute(assetId, trail.judged, {
			userId: batch?.emitterUserId ?? null,
		}),
	)

	// Nothing was written to the current position (an older reading lost the race), so
	// there is no new live state to broadcast and no route to recheck against it.
	if (!saved) return

	// Read once here, so that no subscriber reads it again.
	const [asset] = await db.select().from(assets).where(eq(assets.id, assetId))
	// The places, named, only while dispersed: no extra query for a gathered crew.
	if (asset) {
		emitAssetPositionUpdated(saved, asset.organizationId, await crewPlacesOf(current, contributors))
	}

	// This Asset may be another dispatch's moving
	// `targetAssetId`; fire-and-forget, same precedent as `assign`'s own initial
	// route computation — a stale/failed recheck shouldn't block the position
	// pipeline, and it already logs its own errors' worth of business-level
	// nothing (an ORS failure there is a stored `not_found`/`unavailable` row,
	// not a thrown error).
	void runInBackground('asset.recheck-moved-target', { assetId }, () =>
		recheckPoiAssignmentsForMovedTarget(assetId, { lat: saved.lat, lon: saved.lon }),
	)

	// The mirror check: this Asset may itself be currently
	// *dispatched* somewhere, as well as being someone else's destination. Same
	// fire-and-forget precedent. Not while the crew is dispersed: the centre is
	// where nobody stands, so its distance to the route says nothing.
	if (current.dispersed) return
	void runInBackground('asset.recheck-dispatched-deviation', { assetId }, () =>
		recheckPoiAssignmentForDispatchedAssetDeviation(assetId, { lat: saved.lat, lon: saved.lon }),
	)
}

const POSITION_TOPIC_FILTER = 'navis/operations/+/positions/+'
const POSITION_TOPIC_PATTERN = /^navis\/operations\/([^/]+)\/positions\/[^/]+$/

// A single reading as carried in the MQTT payload (ISO `capturedAt`, wire form) —
// parsed back into a `PositionSample` (`Date` `capturedAt`) below. Malformed entries
// are dropped rather than failing the whole batch.
function parseReading(raw: unknown): Array<PositionSample> {
	if (typeof raw !== 'object' || raw === null) return []
	const { lat, lon, accuracy, heading, speed, capturedAt } = raw as Record<string, unknown>
	if (
		typeof lat !== 'number' ||
		typeof lon !== 'number' ||
		typeof accuracy !== 'number' ||
		typeof capturedAt !== 'string'
	) {
		return []
	}
	return [
		{
			lat,
			lon,
			accuracy,
			heading: typeof heading === 'number' ? heading : null,
			speed: typeof speed === 'number' ? speed : null,
			capturedAt: new Date(capturedAt),
		},
	]
}

mqttClient.subscribe(POSITION_TOPIC_FILTER)

mqttClient.on('message', (topic, payload) => {
	const match = topic.match(POSITION_TOPIC_PATTERN)
	if (!match) return

	const operationId = match[1]
	let parsed: unknown
	try {
		parsed = JSON.parse(payload.toString())
	} catch {
		return
	}
	if (typeof parsed !== 'object' || parsed === null) return
	const { assetId, userId, trackerId, readings } = parsed as Record<string, unknown>
	if (typeof assetId !== 'string') return

	// Part 1 — the batch of raw readings this publish represents, so the
	// recompute below can write one `asset_position_history` row per reading rather
	// than one for the whole lot. A malformed/missing `readings` degrades to the
	// older single-row behavior (`recomputeAssetPosition`'s own fallback)
	// rather than dropping the recompute outright.
	const batchReadings = Array.isArray(readings) ? readings.flatMap(parseReading) : []

	void runInBackground('asset.recompute-position', { assetId, operationId }, () =>
		recomputeAssetPosition(assetId, operationId, {
			batch: {
				emitterUserId: typeof userId === 'string' ? userId : null,
				emitterTrackerId: typeof trackerId === 'string' ? trackerId : null,
				readings: batchReadings,
			},
		}),
	)
})
