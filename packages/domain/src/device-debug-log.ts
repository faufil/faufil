import { z } from 'zod'

import { devicePlatformSchema } from './device'

// Device debug-log ingestion. These schemas mirror the
// `device_debug_log` table (packages/db/src/schema.ts), kept in sync by hand — same
// precedent as `feedback.ts` ↔ `feedback`.

// The largest single upload the server accepts. Same 200 KB ceiling as
// `feedback.diagnosticLog` (both carry the same App Terrain diagnostic log), and the
// log is itself bounded to 500 entries — a comfortable margin. Past this the
// ingestion procedure REFUSES with a readable error; it never truncates in silence
// (this is the first product surface accepting client-produced content in
// volume, so the refusal has to be legible).
export const DEVICE_DEBUG_LOG_MAX_BYTES = 200_000

// `device_debug_log.ingest` input — the client contributes the formatted diagnostic
// log, the entry sequence window it covers, and the Tier-1 device context it alone
// knows (its OS, a clean OS version, its build sha). The uploader identity is NEVER
// client-sent: it is the authenticated caller (ctx.session), snapshotted server-side
// onto the row. The diagnostic log is field-only (android/ios), so `platform` reuses
// the device registry's OS set rather than feedback's web-inclusive one.
export const ingestDeviceDebugLogInputSchema = z.object({
	platform: devicePlatformSchema,
	// A real build identifier (git SHA at build time), never the `0.0.0` package version.
	appVersion: z.string().min(1).max(200),
	// The OS version as a clean number (`14`, `17.5`). Null when the native module
	// can't supply it.
	osVersion: z.string().max(200).nullable().optional(),
	// The entry sequence window this upload covers, inclusive. Strictly increasing and
	// clock-independent, so the reader can detect a skipped or overlapping upload. A
	// well-formed window has `fromSeq <= toSeq` (a single-entry upload has them equal).
	fromSeq: z.number().int().nonnegative(),
	toSeq: z.number().int().nonnegative(),
	// The formatted diagnostic-log payload. Non-empty (an empty window has nothing to
	// upload) and bounded — see DEVICE_DEBUG_LOG_MAX_BYTES.
	log: z.string().min(1).max(DEVICE_DEBUG_LOG_MAX_BYTES),
})
export type IngestDeviceDebugLogInput = z.infer<typeof ingestDeviceDebugLogInputSchema>

// `device_debug_log.list` input (Instance Manager read) — filterable by uploader and
// by time window, both optional and independent (an absent filter is simply not
// applied). `from`/`to` bound `createdAt` (inclusive lower, exclusive upper — the
// usual half-open window).
export const listDeviceDebugLogsInputSchema = z.object({
	userId: z.string().optional(),
	// `z.coerce.date()` for a tRPC *input*: no data transformer in this repo, so
	// the client's ISO string must coerce to `Date` (a real `Date` passes through). Latent
	// until now (no UI calls `deviceDebugLog.list` yet), fixed before
	// it gets a caller.
	from: z.coerce.date().optional(),
	to: z.coerce.date().optional(),
})
export type ListDeviceDebugLogsInput = z.infer<typeof listDeviceDebugLogsInputSchema>

// The Supervision drill-down's own read: one Tracker, the panel's window, paged.
// Separate from `listDeviceDebugLogsInputSchema` above rather than an extension of it,
// because this one is *audited* and that one is not — conflating them would make it
// possible to read a named person's technical log through an unaudited door by accident.
export const listTrackerDebugLogsInputSchema = z.object({
	// Nullable for the same forward-compat reason as the frames read: a future
	// user-less Organization Tracker has no uploads at all.
	userId: z.string().nullable(),
	// The same explicit interval as the raw-frames read, because one control on
	// screen drives both. See supervision-interval.ts.
	// `z.coerce.date()` (tRPC input, no data transformer).
	from: z.coerce.date(),
	to: z.coerce.date(),
	// Deliberately small: an upload can be long, and several accumulate. The screen
	// must stay usable without loading everything at once (an explicit AC).
	limit: z.number().int().min(1).max(20).default(5),
	cursor: z.object({ createdAt: z.string(), id: z.string() }).nullish(),
})
export type ListTrackerDebugLogsInput = z.infer<typeof listTrackerDebugLogsInputSchema>

// A persisted device debug-log row, denormalized and FK-free so it survives the
// deletion of the account that produced it.
export const deviceDebugLogSchema = z.object({
	id: z.string().uuid(),
	userId: z.string(),
	userLabel: z.string(),
	platform: devicePlatformSchema,
	osVersion: z.string().nullable(),
	appVersion: z.string(),
	fromSeq: z.number().int(),
	toSeq: z.number().int(),
	log: z.string(),
	createdAt: z.date(),
})
export type DeviceDebugLog = z.infer<typeof deviceDebugLogSchema>
