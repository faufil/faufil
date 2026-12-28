// The arrival slice of the POI Assignment engine: a destination's
// human-readable name, the paired Journal entries an arrival produces, and the doors
// that execute one (the idempotent `markPoiAssignmentArrived`, and its server-detected
// trigger `checkPoiAssignmentArrivalOnRecompute`). Split out of `poi-assignment-routing.ts`
// for its file-size budget. Imported by `routers/poi-assignment.ts` (manual/client doors)
// and `realtime.ts` (server-detected arrival at position recompute).
import { and, assets, db, eq, isNull, poiAssignments, pointsOfInterest } from '@faufil/db'

import { type JudgedPoint, firstArrivalPoint } from './judged-point'
import {
	ARRIVAL_PROXIMITY_METERS,
	applyMissionStatusTransition,
	resolveAssignmentDestination,
} from './poi-assignment-routing'
import { emitPoiAssignmentArrived } from './realtime-events'
import { logSystemEvent } from './system-journal'

// A human-readable label for a POI Assignment's polymorphic destination (POI
// name or target Asset's name), used for log-entry descriptions/labels. Returns
// `undefined` if the destination row itself has since been deleted (POI/target Asset
// removed) — same "fall back to the raw id" precedent `acknowledge`/`markArrived`
// already applied to a missing POI, generalized to either destination kind.
export async function resolveDestinationName(
	poiId: string | null,
	targetAssetId: string | null,
): Promise<string | undefined> {
	if (poiId) {
		const [poi] = await db
			.select({ name: pointsOfInterest.name })
			.from(pointsOfInterest)
			.where(eq(pointsOfInterest.id, poiId))
		return poi?.name
	}
	if (targetAssetId) {
		const [targetAsset] = await db
			.select({ name: assets.name })
			.from(assets)
			.where(eq(assets.id, targetAssetId))
		return targetAsset?.name
	}
	return undefined
}

// A POI Assignment row, as the Journal-logging helpers below need it. Lives here
// so `markPoiAssignmentArrived`, reached from the router and from `realtime.ts`,
// shares the same logging tail as `unassign`/`acknowledge`.
export type PoiAssignmentEventSubject = {
	id: string
	operationId: string
	assetId: string
	poiId: string | null
	targetAssetId: string | null
}

// Split from logPoiAssignmentEvent so markPoiAssignmentArrived (two logs) doesn't re-query.
export async function resolvePoiAssignmentEventContext(existing: PoiAssignmentEventSubject) {
	const [assetRow] = await db
		.select({ name: assets.name })
		.from(assets)
		.where(eq(assets.id, existing.assetId))
	const destinationName = await resolveDestinationName(existing.poiId, existing.targetAssetId)
	return { assetRow, destinationName }
}

// The Journal entry unassign/acknowledge/markPoiAssignmentArrived log — same shape,
// `code`/verb differ. `actorId` is null for a server-detected arrival fed by a
// Tracker/beacon reading, as after anonymization.
export function logPoiAssignmentEvent(
	existing: PoiAssignmentEventSubject,
	actorId: string | null,
	code: 'POI_ASSIGNMENT_UNASSIGNED' | 'POI_ASSIGNMENT_ACKNOWLEDGED' | 'POI_ASSIGNMENT_ARRIVED',
	verb: string,
	{ assetRow, destinationName }: Awaited<ReturnType<typeof resolvePoiAssignmentEventContext>>,
	options: { notifyAuthor?: boolean } = {},
): void {
	logSystemEvent({
		operationId: existing.operationId,
		actorId,
		notifyAuthor: options.notifyAuthor,
		code,
		description: `${assetRow?.name ?? existing.assetId} ${verb} ${destinationName ?? existing.poiId ?? existing.targetAssetId}.`,
		visibility: 'OPERATION',
		targetType: 'poiAssignment',
		targetId: existing.id,
		targetLabel: assetRow && destinationName ? `${assetRow.name} → ${destinationName}` : undefined,
	})
}

// The instant an arrival keeps: when it happened, never in the future nor before its
// Dépêche started (a phone clock that is off). Now without one.
export function arrivalInstant(capturedAt: Date | undefined, startedAt: Date, now: Date): Date {
	if (!capturedAt || capturedAt > now) return now
	return capturedAt < startedAt ? startedAt : capturedAt
}

// The one body the three arrival doors converge on (the
// button, App Terrain's proximity detection, the server's detection at recompute).
// `actor.userId` is null for a Tracker reading. Idempotent on `endedAt`: a second call
// (the button racing the detection, a retry) is a silent no-op.
//
// `source` decides who the push reaches: a `detected`
// arrival is a fact, not a gesture, so its author is notified like the rest of the crew
// (an équipage of one would otherwise get nothing); a `manual` press leaves its author
// out. `at` is the reading's instant when the server finds the arrival in a batch.
export async function markPoiAssignmentArrived(
	poiAssignmentId: string,
	actor: { userId: string | null; source: 'manual' | 'detected' },
	at: Date = new Date(),
): Promise<void> {
	const [existing] = await db
		.select()
		.from(poiAssignments)
		.where(eq(poiAssignments.id, poiAssignmentId))
	if (!existing || existing.endedAt) return

	// Of two simultaneous arrivals, only the one whose write ends the row goes on.
	const ended = await db
		.update(poiAssignments)
		.set({ arrivedAt: at, endedAt: at })
		.where(and(eq(poiAssignments.id, existing.id), isNull(poiAssignments.endedAt)))
		.returning({ id: poiAssignments.id })
	if (ended.length === 0) return

	const context = await resolvePoiAssignmentEventContext(existing)
	logPoiAssignmentEvent(existing, actor.userId, 'POI_ASSIGNMENT_ARRIVED', 'arrivé à', context, {
		notifyAuthor: actor.source === 'detected',
	})
	// "désaffecté" is its own fact; no push for it (`arrivedAt` is set).
	logPoiAssignmentEvent(
		existing,
		actor.userId,
		'POI_ASSIGNMENT_UNASSIGNED',
		'désassigné de',
		context,
	)

	// Arrival moves the Moyen to `active` (arrived/busy). Sticky-
	// guarded: a residual arrival must not overwrite a Moyen since set
	// `unavailable`/`out_of_service`. The helper resolves the `active` default by
	// `code` and emits `asset.updated` when it changes.
	await applyMissionStatusTransition(existing.operationId, existing.assetId, 'active')

	const [row] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, existing.id))
	if (row) {
		emitPoiAssignmentArrived(row, {
			assetName: context.assetRow?.name ?? existing.assetId,
			destinationName: context.destinationName ?? existing.poiId ?? existing.targetAssetId ?? '',
		})
	}
}

// Called after every position recompute, the mirror of
// `recheckPoiAssignmentForDispatchedAssetDeviation` checking proximity instead of
// deviation: if the Asset's active dispatch has its destination (same resolution as the
// deviation check) within `ARRIVAL_PROXIMITY_METERS`, the server executes the arrival
// itself, phone in a pocket or not. No-op with no active dispatch or no known destination.
// Every point of the batch, older ones included (`arrival-point.ts`).
export async function checkPoiAssignmentArrivalOnRecompute(
	assetId: string,
	points: ReadonlyArray<JudgedPoint>,
	actor: { userId: string | null },
): Promise<void> {
	const [assignment] = await db
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.assetId, assetId), isNull(poiAssignments.endedAt)))
	if (!assignment) return

	const destination = await resolveAssignmentDestination(assignment)
	if (destination.lat === null || destination.lon === null) return
	const target = { lat: destination.lat, lon: destination.lon }

	const arrival = firstArrivalPoint(points, target, ARRIVAL_PROXIMITY_METERS, assignment.startedAt)
	if (!arrival) return

	await markPoiAssignmentArrived(
		assignment.id,
		{ userId: actor.userId, source: 'detected' },
		arrival.capturedAt,
	)
}
