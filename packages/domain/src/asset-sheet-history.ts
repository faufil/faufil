import { z } from 'zod'

import { operationRoleSchema } from './operation-membership'

// The past of a Moyen as its sheet reads it. Each event is typed data
// (kind, code, names, time), never a sentence: the App Coordination writes the text.

export const assetSheetEventKindSchema = z.enum(['dispatch', 'status', 'message', 'crew', 'other'])
export type AssetSheetEventKind = z.infer<typeof assetSheetEventKindSchema>

// A status as the sheet shows it. `statusId` is null when the status no longer exists or
// was a custom one the Journal only kept the label of.
export const assetSheetStatusSchema = z.object({
	statusId: z.string().uuid().nullable(),
	code: z.string().nullable(),
	label: z.string().nullable(),
})
export type AssetSheetStatus = z.infer<typeof assetSheetStatusSchema>

const destinationSchema = z
	.object({ kind: z.enum(['poi', 'asset']), id: z.string().uuid(), name: z.string() })
	.nullable()

// `id` is unique across kinds and orders events of the same instant; `at` is to the millisecond.
const base = { id: z.string(), at: z.date() }
// After anonymization a person has no name: the event stays, `null` in its place.
const personName = z.string().nullable()

export const assetSheetEventSchema = z.discriminatedUnion('code', [
	z.object({
		...base,
		kind: z.literal('dispatch'),
		code: z.enum(['DISPATCH_SENT', 'DISPATCH_SEEN', 'DISPATCH_ARRIVED', 'DISPATCH_CANCELLED']),
		dispatchId: z.string().uuid(),
		destination: destinationSchema,
		actorName: personName,
	}),
	z.object({
		...base,
		kind: z.literal('status'),
		code: z.literal('STATUS_CHANGED'),
		status: assetSheetStatusSchema,
		actorName: personName,
	}),
	// Readings again after a gap of trip.ts (`TRIP_GAP_MIN_DURATION_MS`), outside a Pause.
	z.object({
		...base,
		kind: z.literal('status'),
		code: z.literal('POSITIONS_RESUMED'),
		lostAt: z.date(),
	}),
	z.object({
		...base,
		kind: z.literal('message'),
		code: z.literal('MESSAGE'),
		messageId: z.string().uuid(),
		authorName: personName,
		text: z.string(),
		urgent: z.boolean(),
	}),
	// The arrivals of the same minute are one event.
	z.object({
		...base,
		kind: z.literal('crew'),
		code: z.literal('CREW_ARRIVED'),
		people: z.array(z.object({ userId: z.string().nullable(), name: personName })),
	}),
	z.object({
		...base,
		kind: z.literal('crew'),
		code: z.literal('CREW_LEFT'),
		userId: z.string().nullable(),
		name: personName,
	}),
	z.object({
		...base,
		kind: z.literal('other'),
		code: z.enum(['ASSET_CREATED', 'ASSET_TEAM_CHANGED']),
		actorName: personName,
	}),
	z.object({
		...base,
		kind: z.literal('other'),
		code: z.enum(['ALERT_RAISED', 'ALERT_CLOSED']),
		alertId: z.string().uuid(),
		cause: z.string(),
		personName,
	}),
	z.object({
		...base,
		kind: z.literal('other'),
		code: z.enum(['SOLO_OUTING_STARTED', 'SOLO_OUTING_ENDED']),
		soloOutingId: z.string().uuid(),
		personName,
	}),
])
export type AssetSheetEvent = z.infer<typeof assetSheetEventSchema>

// `z.coerce.date()`: the client sends back the ISO string it received.
export const assetSheetCursorSchema = z.object({ at: z.coerce.date(), id: z.string().min(1) })
export type AssetSheetCursor = z.infer<typeof assetSheetCursorSchema>

// Most recent first: by instant, then by id (plain code-unit order, like `COLLATE "C"`).
export function compareAssetSheetEvents(
	a: { at: Date; id: string },
	b: { at: Date; id: string },
): number {
	const byTime = b.at.getTime() - a.at.getTime()
	if (byTime !== 0) return byTime
	if (a.id === b.id) return 0
	return a.id < b.id ? 1 : -1
}

// One page of events merged from several sources, each already sorted and holding at
// least `limit + 1` rows when it has more: the cut is exact.
export function mergeAssetSheetPage<T extends { at: Date; id: string }>(
	sources: ReadonlyArray<ReadonlyArray<T>>,
	limit: number,
): { events: T[]; nextCursor: AssetSheetCursor | null } {
	const all = sources.flat().sort(compareAssetSheetEvents)
	const events = all.slice(0, limit)
	const last = events[events.length - 1]
	return {
		events,
		nextCursor: all.length > limit && last ? { at: last.at, id: last.id } : null,
	}
}

export const assetSheetStatusSegmentSchema = z.object({
	status: assetSheetStatusSchema.nullable(),
	startedAt: z.date(),
	// null while it lasts
	endedAt: z.date().nullable(),
})
export type AssetSheetStatusSegment = z.infer<typeof assetSheetStatusSegmentSchema>

// The automatic passes of poi-assignment-routing.ts, which the Journal does not record.
export const AUTO_STATUS_CODES = ['available', 'en_route', 'active'] as const
export type AutoStatusCode = (typeof AUTO_STATUS_CODES)[number]
const AUTO_MANAGED: ReadonlySet<string> = new Set(AUTO_STATUS_CODES)

export type AssetStatusChange =
	| { at: Date; kind: 'set'; status: AssetSheetStatus }
	| { at: Date; kind: 'auto'; code: AutoStatusCode }

function sameStatus(a: AssetSheetStatus | null, b: AssetSheetStatus | null): boolean {
	if (a === null || b === null) return a === b
	if (a.statusId !== null || b.statusId !== null) return a.statusId === b.statusId
	return a.code === b.code && a.label === b.label
}

// Replays the changes from the Moyen's creation. An automatic pass only applies from
// `available`, `en_route` or `active`, as `applyMissionStatusTransition` does, and is
// skipped when the Operation no longer has that status. The last segment carries the
// current status. The segments that meet [since, until) are returned, cut to it.
interface StatusStart {
	at: Date
	status: AssetSheetStatus | null
}

function statusAfter(
	change: AssetStatusChange,
	previous: AssetSheetStatus | null,
	autoStatuses: ReadonlyMap<AutoStatusCode, AssetSheetStatus>,
): AssetSheetStatus | null {
	if (change.kind === 'set') return change.status
	const managed = previous === null || (previous.code !== null && AUTO_MANAGED.has(previous.code))
	return managed ? (autoStatuses.get(change.code) ?? null) : null
}

// Two changes at the same instant: the later one wins. Equal neighbours merge.
function pushStart(starts: StatusStart[], start: StatusStart): void {
	const top = starts[starts.length - 1]
	if (top && top.at.getTime() === start.at.getTime()) starts.pop()
	const below = starts[starts.length - 1]
	if (!below || !sameStatus(below.status, start.status)) starts.push(start)
}

function replayStatuses(params: {
	createdAt: Date
	initial: AssetSheetStatus | null
	changes: ReadonlyArray<AssetStatusChange>
	autoStatuses: ReadonlyMap<AutoStatusCode, AssetSheetStatus>
	current: AssetSheetStatus
}): StatusStart[] {
	const starts: StatusStart[] = [{ at: params.createdAt, status: params.initial }]
	const ordered = [...params.changes].sort((a, b) => a.at.getTime() - b.at.getTime())
	for (const change of ordered) {
		const previous = starts[starts.length - 1]?.status ?? null
		const next = statusAfter(change, previous, params.autoStatuses)
		if (next === null || sameStatus(previous, next)) continue
		pushStart(starts, {
			at: change.at < params.createdAt ? params.createdAt : change.at,
			status: next,
		})
	}
	const last = starts[starts.length - 1]
	if (last && !sameStatus(last.status, params.current)) {
		const before = starts[starts.length - 2]
		if (before && sameStatus(before.status, params.current)) starts.pop()
		else last.status = params.current
	}
	return starts
}

function cutToWindow(
	starts: ReadonlyArray<StatusStart>,
	window: { since: Date; until: Date; now: Date },
): AssetSheetStatusSegment[] {
	const segments: AssetSheetStatusSegment[] = []
	starts.forEach((start, index) => {
		const end = starts[index + 1]?.at ?? null
		if (start.at >= window.until || (end !== null && end <= window.since)) return
		const openEnd = window.until < window.now ? window.until : null
		const cutEnd = end === null ? openEnd : end
		segments.push({
			status: start.status,
			startedAt: start.at < window.since ? window.since : start.at,
			endedAt: cutEnd !== null && cutEnd > window.until ? window.until : cutEnd,
		})
	})
	return segments
}

export function buildStatusSegments(params: {
	createdAt: Date
	initial: AssetSheetStatus | null
	changes: ReadonlyArray<AssetStatusChange>
	autoStatuses: ReadonlyMap<AutoStatusCode, AssetSheetStatus>
	current: AssetSheetStatus
	since: Date
	until: Date
	now: Date
}): AssetSheetStatusSegment[] {
	return cutToWindow(replayStatuses(params), params)
}

// `getPerson`: what the sheet of one person shows. `null` where the caller may not see it.
export const assetSheetPersonSchema = z.object({
	userId: z.string(),
	name: z.string(),
	role: operationRoleSchema.nullable(),
	lastPosition: z
		.object({
			capturedAt: z.date(),
			accuracy: z.number(),
			batteryLevel: z.number().nullable(),
		})
		.nullable(),
	assets: z
		.array(
			z.object({
				assetId: z.string().uuid(),
				assetName: z.string(),
				startedAt: z.date(),
				endedAt: z.date().nullable(),
			}),
		)
		.nullable(),
	email: z.string().nullable(),
	batteryHistory: z.array(z.object({ capturedAt: z.date(), level: z.number() })).nullable(),
})
export type AssetSheetPerson = z.infer<typeof assetSheetPersonSchema>
