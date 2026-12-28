import { db, eq, operations, positions } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { mqttClient } from './realtime'

// A closed Operation stops ingesting live positions. The instant that matters is
// the reading's own `capturedAt`, not its arrival time: a batch captured before `closedAt`
// and caught up afterwards (offline backlog) is still genuine history and stays accepted,
// the same capture-time logic as the Pause intervals. Reopening (status leaves
// CLOSED, `closedAt` reset) lifts the rule with no other gesture.
//
// Returns `null` while the Operation is not CLOSED. A CLOSED row with no `closedAt` (it
// predates the column) falls back to `updatedAt`, so such an Operation still stops.
export async function resolveOperationClosedAt(operationId: string): Promise<Date | null> {
	const [operation] = await db
		.select({
			status: operations.status,
			closedAt: operations.closedAt,
			updatedAt: operations.updatedAt,
		})
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation || operation.status !== 'CLOSED') return null
	return operation.closedAt ?? operation.updatedAt
}

export function wasCapturedAfterClosure(closedAt: Date | null, capturedAt: Date): boolean {
	return closedAt !== null && capturedAt > closedAt
}

// Distinct from `no-active-assignment` (a BAD_REQUEST client bug) so the App
// Terrain can tell "this Operation is over" and stop tracking instead of retrying.
// Refuses only when EVERY reading is post-closure: a mixed batch keeps its backlog, and
// the backstop in `insertAndPublishPositions` drops the rest.
export function assertNotCapturedAfterClosure(closedAt: Date | null, capturedAts: Date[]): void {
	if (capturedAts.length > 0 && capturedAts.every((at) => wasCapturedAfterClosure(closedAt, at))) {
		throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'OPERATION_CLOSED' })
	}
}

// A single raw position reading, as persisted to the `positions` history table and
// fanned out on MQTT. Shared shape for every ingestion path (human + trackers).
export interface PositionReading {
	lat: number
	lon: number
	accuracy: number
	heading: number | null
	speed: number | null
	batteryLevel: number | null
	capturedAt: Date
}

// Single source of truth for "persist a raw reading (History, §2.7), then publish it on
// MQTT to trigger the asset_positions recompute" (apps/api's realtime.ts). Shared by the
// human report (`position.report`) and both tracker paths (`tracker.report`, meshtastic
// `applyNodeReport`), which each hand-wrote the identical insert + topic + payload.
//
// Now a thin wrapper over the grouped form below, so the single- and multi-reading
// paths cannot drift on the two rules that matter (conflict handling, conditional
// publish). Returns whether a row was actually inserted: `false` means the reading was a
// duplicate under `positions_user_captured_at_uniq` and nothing was broadcast.
//
// The recompute consumer keys on `operationId` (topic) + `assetId` (payload) only;
// `topicSegment` is the opaque last topic segment — the reporting user id for the human
// path, or `tracker-<id>` for a tracker — and does not affect the consumer. `userId` and
// `trackerId` are mutually exclusive (a reading comes from a crew member OR a device).
// Keeping the insert and publish together here guarantees the payload the consumer sees
// can never drift between the three callers (the invariant those sites previously
// asserted only by hand-copied comments).
export async function insertAndPublishPosition(params: {
	operationId: string
	assetId: string
	userId: string | null
	trackerId: string | null
	topicSegment: string
	reading: PositionReading
}): Promise<boolean> {
	const inserted = await insertAndPublishPositions({ ...params, readings: [params.reading] })
	return inserted > 0
}

// The grouped form, backing `position.reportBatch`. Two things distinguish it
// from calling the singular version in a loop, and both are the point of the ticket:
//
//   1. **One INSERT for the whole lot**, not one per reading.
//   2. **One MQTT publish for the lot**, gated on the reading with the highest
//      `capturedAt` having actually been inserted (not a duplicate). Every publish
//      triggers an `asset_positions` recompute plus a realtime fan-out to the App PC,
//      so replaying a 40-point backlog used to cost 40 recomputes and 40 broadcasts to
//      deliver one genuinely useful position.
//
//      Part 1 — the publish itself now carries every reading that survived
//      the conflict check, older ones included: the recompute it triggers uses them to
//      write one `asset_position_history` row per reading instead of collapsing the
//      whole lot into one. `positions` already kept every reading; the trail can now
//      match it without costing a second recompute per reading.
//
// Returns how many rows were actually inserted (i.e. were not duplicates).
//
// `ON CONFLICT DO NOTHING` leans on `positions_user_captured_at_uniq` (migration 0061):
// re-sending a reading — which a timeout-and-retry client now does by construction —
// inserts nothing and, crucially, publishes nothing. Without the conditional publish, a
// re-send would produce a duplicate realtime broadcast even with no duplicate row.
// Verified against Postgres: DO NOTHING also collapses duplicates *within* a single
// statement (unlike DO UPDATE, which errors), so a lot that repeats a reading is safe.
export async function insertAndPublishPositions(params: {
	operationId: string
	assetId: string
	userId: string | null
	trackerId: string | null
	topicSegment: string
	readings: PositionReading[]
}): Promise<number> {
	const { operationId, assetId, userId, trackerId, topicSegment } = params

	// The choke point every ingestion path funnels through (app, native sync,
	// tracker, Meshtastic), so a path that forgets to check cannot leak a position.
	// Callers that want a distinct rejection (tRPC error, REST reason) check beforehand
	// with `resolveOperationClosedAt`; this is the backstop.
	const closedAt = await resolveOperationClosedAt(operationId)
	const readings = params.readings.filter(
		(reading) => !wasCapturedAfterClosure(closedAt, reading.capturedAt),
	)
	if (readings.length === 0) return 0

	// Ids are minted here rather than read back positionally: `RETURNING` reports only
	// the rows that survived the conflict check, in no guaranteed order, so matching an
	// inserted row to its reading needs a key we chose ourselves.
	const rows = readings.map((reading) => ({
		id: generateId(),
		operationId,
		userId,
		trackerId,
		assetId,
		lat: reading.lat,
		lon: reading.lon,
		accuracy: reading.accuracy,
		heading: reading.heading,
		speed: reading.speed,
		batteryLevel: reading.batteryLevel,
		capturedAt: reading.capturedAt,
		reading,
	}))

	const inserted = await db
		.insert(positions)
		.values(rows.map(({ reading: _reading, ...row }) => row))
		.onConflictDoNothing()
		.returning({ id: positions.id })
	const insertedIds = new Set(inserted.map((row) => row.id))
	if (insertedIds.size === 0) return 0

	// The freshest reading of the lot — the one the PC's map should end up showing.
	const newest = rows.reduce((best, row) =>
		row.capturedAt.getTime() > best.capturedAt.getTime() ? row : best,
	)
	if (insertedIds.has(newest.id)) {
		await publishPositions({
			operationId,
			assetId,
			userId,
			trackerId,
			topicSegment,
			readings: rows.filter((row) => insertedIds.has(row.id)).map((row) => row.reading),
		})
	}

	return insertedIds.size
}

async function publishPositions(params: {
	operationId: string
	assetId: string
	userId: string | null
	trackerId: string | null
	topicSegment: string
	readings: PositionReading[]
}): Promise<void> {
	const { operationId, assetId, userId, trackerId, topicSegment, readings } = params
	await mqttClient.publishAsync(
		`navis/operations/${operationId}/positions/${topicSegment}`,
		JSON.stringify({
			assetId,
			userId,
			trackerId,
			readings: readings.map((reading) => ({
				lat: reading.lat,
				lon: reading.lon,
				accuracy: reading.accuracy,
				heading: reading.heading,
				speed: reading.speed,
				batteryLevel: reading.batteryLevel,
				capturedAt: reading.capturedAt.toISOString(),
			})),
		}),
	)
}
