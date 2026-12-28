import { z } from 'zod'

// A device's system clock can drift by a few minutes (no NTP, or a wall
// clock fix applied while offline); this tolerance absorbs that without accepting
// a grossly wrong clock (a stray year-2099 reading, confirmed accepted and stored
// before this ticket). Past `recomputeAssetPosition`'s `setWhere: lt(lastCapturedAt,
// …)` (packages/shared/src/realtime.ts), a future `capturedAt` wins every later
// comparison forever, freezing the Moyen's position on the map until a manual DB
// purge — the one bound here that protects against a *permanent* failure rather than one bad
// reading.
export const CAPTURED_AT_MAX_FUTURE_SKEW_MS = 5 * 60 * 1000

function isNotTooFarInTheFuture(date: Date): boolean {
	return date.getTime() <= Date.now() + CAPTURED_AT_MAX_FUTURE_SKEW_MS
}

export const capturedAtSchema = z.coerce.date().refine(isNotTooFarInTheFuture, {
	message: `capturedAt cannot be more than ${CAPTURED_AT_MAX_FUTURE_SKEW_MS}ms in the future`,
})

// The geographic domain. An unbounded z.number() accepted `lat: 1000`,
// `lon: 88888` as-is (reproduced by probe against the local API).
export const latitudeSchema = z.number().finite().gte(-90).lte(90)
export const longitudeSchema = z.number().finite().gte(-180).lte(180)

// The floor keeps a denormalized near-zero value (`1e-320`, accepted by the
// former `.positive()`) from producing a `1 / accuracy` weight so large it turns
// `averageContributors`' weighted mean (packages/shared/src/realtime.ts) into `NaN`,
// which is then broadcast to every SSE subscriber as the Asset's position. The
// ceiling keeps a claimed accuracy so bad it carries no signal from dominating that
// same average — any real GPS/Meshtastic/cell reading sits far inside both bounds.
export const ACCURACY_MIN_METERS = 0.01
export const ACCURACY_MAX_METERS = 50_000
export const accuracyMetersSchema = z
	.number()
	.finite()
	.gte(ACCURACY_MIN_METERS)
	.lte(ACCURACY_MAX_METERS)

// A compass heading is [0, 360); `heading: 720` was accepted before this
// ticket. Nullable/optional (a fix can omit it) stays the caller's own schema.
export const headingDegreesSchema = z.number().finite().gte(0).lte(360)

// A negative speed was accepted before this ticket. The ceiling is a
// generous bound for any ground/marine/light-aircraft use this product targets.
export const SPEED_MAX_METERS_PER_SECOND = 150
export const speedMetersPerSecondSchema = z
	.number()
	.finite()
	.gte(0)
	.lte(SPEED_MAX_METERS_PER_SECOND)

// MQTT payload / position.report input shape. `heading`/`speed`/
// `batteryLevel` are nullable: a GPS can omit them even on mobile. `capturedAt` is the
// client-supplied GPS timestamp, not server receipt time (a batch can arrive late).
export const positionReportInputSchema = z.object({
	operationId: z.string().uuid(),
	lat: latitudeSchema,
	lon: longitudeSchema,
	accuracy: accuracyMetersSchema,
	heading: headingDegreesSchema.nullable().optional(),
	speed: speedMetersPerSecondSchema.nullable().optional(),
	batteryLevel: z.number().int().min(0).max(100).nullable().optional(),
	capturedAt: capturedAtSchema,
})
export type PositionReportInput = z.infer<typeof positionReportInputSchema>

// The grouped form of the above. A field device emits a GPS fix roughly
// every 2s (DISTANCE_FILTER_METERS at walking pace) and used to fire one
// unbounded `position.report` per fix; `httpBatchLink` only groups what is
// scheduled in the same tick, so two fixes 2s apart were two POSTs. On a
// degraded network that became 100+ concurrent requests to one host — the same
// OkHttp-pool exhaustion once seen with SSE, which makes every other
// in-flight request hang too.
//
// `operationId` is hoisted to the lot rather than repeated per reading: a client
// only ever reports against its own current Assignment, so a batch is by
// construction single-Operation, and hoisting removes any need to validate
// cross-reading coherence server-side.
//
// Bounded at 100 so one request stays a bounded amount of server work (the
// procedure does one authorization pass and one MQTT publish per lot, but still
// one INSERT per reading). `min(1)` because an empty lot is a client bug, not a
// no-op worth accepting silently.
export const positionReportBatchInputSchema = z.object({
	operationId: z.string().uuid(),
	readings: z
		.array(positionReportInputSchema.omit({ operationId: true }))
		.min(1)
		.max(100),
})
export type PositionReportBatchInput = z.infer<typeof positionReportBatchInputSchema>
// One reading inside a batch — the per-report shape minus the hoisted Operation.
export type PositionBatchReading = PositionReportBatchInput['readings'][number]

// CONTEXT.md — Asset Position: the map-displayed, accuracy-weighted average of every
// Tracker currently feeding an Asset — a current-state projection, not a raw reading.
// `accuracy: null` means this row is a manual placement (map drag / "Placer sur la
// carte"), not backed by a real GPS reading — the next real report overwrites it
// wholesale via `recomputeAssetPosition`, no precedence flag needed.
// `heading`/`speed` are never averaged across crew like lat/lon — taken from
// whichever crew member's raw reading is most recently captured; null for a manual
// placement or a Tracker report that never carried them.
export const assetPositionSchema = z.object({
	assetId: z.string().uuid(),
	operationId: z.string().uuid(),
	lat: z.number(),
	lon: z.number(),
	accuracy: z.number().nullable(),
	heading: z.number().nullable(),
	speed: z.number().nullable(),
	lastCapturedAt: z.date(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type AssetPosition = z.infer<typeof assetPositionSchema>

// Manual placement (map drag, « Placer par coordonnées »), authorized like `asset.update`.
// `capturedAt` (default now) and `source` (default `map`) say when and how it was read.
export const manualPositionSourceSchema = z.enum(['map', 'radio', 'sms', 'other'])
export type ManualPositionSource = z.infer<typeof manualPositionSourceSchema>
export const setManualPositionInputSchema = z.object({
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
	lat: latitudeSchema,
	lon: longitudeSchema,
	capturedAt: z.coerce.date().optional(),
	source: manualPositionSourceSchema.optional(),
})
export type SetManualPositionInput = z.infer<typeof setManualPositionInputSchema>
// `history`: older than the Moyen's position, so it entered the trail and the Journal only.
export const setManualPositionOutputSchema = z.object({ outcome: z.enum(['current', 'history']) })
