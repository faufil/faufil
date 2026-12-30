import {
	and,
	asc,
	assetStatusDefinitions,
	assets,
	assignments,
	db,
	eq,
	isNull,
	logEntries,
} from '@faufil/db'
import { TRPCError } from '@trpc/server'

import { type OperationIngestWindow, resolveOperationIngestWindow } from './operation-ingest-window'

// The Organization-scoping rule: the caller's own Organization is that of their
// currently assigned Asset. Shared with `subscribeField` (field-position-visibility.ts)
// and `tour-routes.ts`, so the callers can never drift apart.
export async function resolveOwnOrganizationId(
	userId: string,
	operationId: string,
): Promise<string | null> {
	const [own] = await db
		.select({ organizationId: assets.organizationId })
		.from(assignments)
		.innerJoin(assets, eq(assets.id, assignments.assetId))
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
	return own?.organizationId ?? null
}

// The authorization pass `report` and `reportBatch` share, extracted so a batch
// pays it once for the whole lot and so the two procedures can never disagree about who
// may report. Three distinct outcomes, deliberately typed apart:
//
//   - no active Assignment → `no-active-assignment` (there is no "positionless
//     floating user" state, so this is a client bug worth surfacing);
//   - Moyen `unavailable` → `paused`, a SILENT drop. A crew on an
//     indefinite Pause stops being shared: nothing is ingested and nothing is broadcast.
//     Narrowed what this guarantees — the server stops *recording and
//     broadcasting*, while a device may still transmit until it learns of the Pause — but
//     this function's job is unchanged, it is the server-side authority that makes that
//     guarantee true;
//   - otherwise → `accepted`, with the Asset to attribute the readings to.
//
// Returns all three as data rather than throwing on the first. This is
// consumed by two transports with opposite needs: tRPC turns `no-active-assignment` into a
// `BAD_REQUEST` (below), while the REST ingestion route answers 2xx to it, because on that
// transport a non-2xx means "retry forever" and would wedge the device's whole queue. A
// thrown `TRPCError` re-read by string-matching `err.code` used to bridge the two;
// this is that bridge removed.
export type ReportTarget =
	// `closedAt` is non-null when the Operation is CLOSED: the caller must still
	// accept readings captured before it (offline backlog) and reject the later ones.
	// `window` also says when it opened: a reading captured before is not taken either.
	| { outcome: 'accepted'; assetId: string; closedAt: Date | null; window: OperationIngestWindow }
	| { outcome: 'paused' }
	| { outcome: 'no-active-assignment' }

// The Pause guard, promoted from a property of this one ingestion
// path to a domain rule: "in Pause" now means exactly one thing, checked the
// same way regardless of which door a write comes through. `message.send`
// (packages/shared/src/routers/message.ts) calls this directly rather than
// duplicating the status join, so a Moyen's Pause can never mean one thing for
// a position report and something subtly different for a message.
export async function isAssetPaused(assetId: string): Promise<boolean> {
	const [asset] = await db
		.select({ statusCode: assetStatusDefinitions.code })
		.from(assets)
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(eq(assets.id, assetId))
	return asset?.statusCode === 'unavailable'
}

export async function resolveReportTarget(
	userId: string,
	operationId: string,
): Promise<ReportTarget> {
	const [assignment] = await db
		.select()
		.from(assignments)
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
	if (!assignment) return { outcome: 'no-active-assignment' }

	if (await isAssetPaused(assignment.assetId)) return { outcome: 'paused' }

	const window = await resolveOperationIngestWindow(operationId)
	return { outcome: 'accepted', assetId: assignment.assetId, closedAt: window.closedAt, window }
}

// "Résiduel assumé" — `isAssetPaused` above only answers "is this Asset
// paused RIGHT NOW", which is what `resolveReportTarget` needs for a live report. It
// cannot catch a native-SDK batch that caught up its offline backlog after a Pause was
// already lifted: by the time such a batch arrives, the Asset's current status says
// `available` again, so a reading actually captured *during* the Pause sails through.
//
// A `PauseInterval` is one continuous stretch an Asset spent `unavailable`, derived from
// the Journal's `ASSET_STATUS_CHANGED` trail rather than a new table/column
// dedicated to Pause — every door that flips `assets.statusId` to/from `unavailable`
// (PC `asset.update`, self-service `asset.setMyStatus`, and leave-operation, which
// funnels through the latter) already writes one of these entries. `end: null` means
// still ongoing (the Asset is unavailable as of the last entry read) — in practice this
// shouldn't come up here, since `resolveReportTarget` already turned away a currently-
// paused Asset before this is ever called, but a reading landing in the small race
// between that check and this query should still be rejected, not silently accepted.
export interface PauseInterval {
	start: Date
	end: Date | null
}

export async function resolveAssetPauseIntervals(assetId: string): Promise<PauseInterval[]> {
	const entries = await db
		.select({ newStatusCode: logEntries.newStatusCode, createdAt: logEntries.createdAt })
		.from(logEntries)
		.where(
			and(
				eq(logEntries.targetType, 'asset'),
				eq(logEntries.targetId, assetId),
				eq(logEntries.code, 'ASSET_STATUS_CHANGED'),
			),
		)
		.orderBy(asc(logEntries.createdAt))

	const intervals: PauseInterval[] = []
	let pauseStart: Date | null = null
	for (const entry of entries) {
		if (entry.newStatusCode === 'unavailable') {
			pauseStart ??= entry.createdAt
		} else if (pauseStart) {
			intervals.push({ start: pauseStart, end: entry.createdAt })
			pauseStart = null
		}
	}
	if (pauseStart) intervals.push({ start: pauseStart, end: null })
	return intervals
}

export function wasCapturedDuringPause(intervals: PauseInterval[], capturedAt: Date): boolean {
	return intervals.some(
		(interval) =>
			capturedAt >= interval.start && (interval.end === null || capturedAt < interval.end),
	)
}

// The `no-active-assignment` outcome as tRPC has always surfaced it. Kept as a named
// helper so `report`/`reportBatch` raise the byte-identical error they always did —
// already-deployed App Terrain builds match on it.
export function assertReportTargetResolved(
	target: ReportTarget,
): asserts target is Exclude<ReportTarget, { outcome: 'no-active-assignment' }> {
	if (target.outcome === 'no-active-assignment') {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'No active Assignment' })
	}
}

// The wire shape (nullable-optional `heading`/`speed`/`batteryLevel`) normalized to the
// ingest shape (explicitly nullable). Identical for a unit report and a batch reading —
// the batch schema is the unit one minus the hoisted `operationId`.
export function toPositionReading(input: {
	lat: number
	lon: number
	accuracy: number
	heading?: number | null
	speed?: number | null
	batteryLevel?: number | null
	capturedAt: Date
}) {
	return {
		lat: input.lat,
		lon: input.lon,
		accuracy: input.accuracy,
		heading: input.heading ?? null,
		speed: input.speed ?? null,
		batteryLevel: input.batteryLevel ?? null,
		capturedAt: input.capturedAt,
	}
}
