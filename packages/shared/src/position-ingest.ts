import { db, positions } from '@faufil/db'
import { generateId } from '@faufil/domain'

import { outsideIngestWindow, resolveOperationIngestWindow } from './operation-ingest-window'
import { mqttClient } from './realtime'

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
// MQTT to trigger the asset_positions recompute" (apps/api's realtime.ts), for every path:
// phone, `tracker.report`, Meshtastic `applyNodeReport` and `POST /v1/readings`.
//
// A thin wrapper over the grouped form below, so the paths cannot drift on conflict handling
// and conditional publish. `false` means a duplicate: nothing inserted, nothing broadcast.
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
// `ON CONFLICT DO NOTHING` leans on the unique indexes on (user or tracker, captured_at):
// re-sending a reading — which a timeout-and-retry client now does by construction —
// inserts nothing and, crucially, publishes nothing. Without the conditional publish, a
// re-send would produce a duplicate realtime broadcast even with no duplicate row.
// Verified against Postgres: DO NOTHING also collapses duplicates *within* a single
// statement (unlike DO UPDATE, which errors), so a lot that repeats a reading is safe.
type PositionsInsert = Omit<Parameters<typeof insertAndPublishPosition>[0], 'reading'> & {
	readings: PositionReading[]
}

export async function insertAndPublishPositions(params: PositionsInsert): Promise<number> {
	return (await insertAndPublishPositionReadings(params)).size
}

// The same, returning the readings actually inserted (the others were duplicates or outside
// the Operation's window).
export async function insertAndPublishPositionReadings(
	params: PositionsInsert,
): Promise<Set<PositionReading>> {
	const { operationId, assetId, userId, trackerId, topicSegment } = params

	// The choke point every ingestion path funnels through (app, native sync,
	// tracker, Meshtastic), so a path that forgets to check cannot leak a position.
	// Callers that want a distinct rejection (tRPC error, REST reason) check beforehand
	// with `resolveOperationIngestWindow`; this is the backstop. A reading outside the
	// window is dropped without an error: the app and the trackers already installed know no
	// "not open yet" error, and a tracker still gets its "seen at" and battery refreshed.
	const window = await resolveOperationIngestWindow(operationId)
	const readings = params.readings.filter(
		(reading) => !outsideIngestWindow(window, reading.capturedAt),
	)
	if (readings.length === 0) return new Set()

	// Ids are minted here: `RETURNING` reports only the rows that survived the conflict
	// check, in no guaranteed order, so matching a row to its reading needs our own key.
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
	const insertedRows = rows.filter((row) => insertedIds.has(row.id))
	if (insertedRows.length === 0) return new Set()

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
			readings: insertedRows.map((row) => row.reading),
		})
	}
	return new Set(insertedRows.map((row) => row.reading))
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
