// Writes a raw reading straight to `positions`, bypassing `position.report`'s
// real MQTT publish. The arrival-detection tests drive `recomputeAssetPosition`
// directly for a deterministic assertion, so the row just needs to exist for the
// recompute to pick up; publishing it too would only invite a second,
// uncontrolled recompute racing that one.
import { db, positions, sql } from '@faufil/db'

export async function insertRawPosition(params: {
	operationId: string
	assetId: string
	userId?: string | null
	trackerId?: string | null
	lat: number
	lon: number
}) {
	await db.insert(positions).values({
		id: crypto.randomUUID(),
		operationId: params.operationId,
		assetId: params.assetId,
		userId: params.userId ?? null,
		trackerId: params.trackerId ?? null,
		lat: params.lat,
		lon: params.lon,
		accuracy: 10,
		heading: null,
		speed: null,
		batteryLevel: null,
		// Postgres's clock, not Node's: the dispatch's `startedAt` is
		// `defaultNow()`, and a reading earlier than it is never an arrival.
		// The second of margin keeps it after `startedAt`.
		capturedAt: sql`now() + interval '1 second'`,
	})
}
