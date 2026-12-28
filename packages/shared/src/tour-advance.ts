// The one body behind « Naviguer vers le point suivant » (`tour.advance`)
// and the server's own passage when a Moyen leaves the POI it reached
// (`tour-departure.ts`): the first planned POI becomes the Moyen's active Dépêche.
//
// The Moyen's row is locked for the transaction, so two advances of the same Moyen run one
// after the other and the second sees what the first did: a press on site racing the
// departure, a duplicated reading or two recomputes at once never skip a POI.
import {
	and,
	asc,
	db,
	desc,
	eq,
	isNull,
	poiAssignments,
	pointsOfInterest,
	tourStops,
} from '@faufil/db'
import { generateId } from '@faufil/domain'

import { emitTourChanged } from './realtime-events'
import { endActiveDispatch, lockAssetDispatch } from './subject-locks'
import { logSystemEvent } from './system-journal'
import { type ReplayedGesture, abandoned, replayOutcome } from './tour-advance-replay'

type Db = typeof db
export type { ReplayedGesture }
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

// Stops of one Moyen, in order.
export async function stopsOf(tx: Db | Tx, assetId: string) {
	return tx
		.select()
		.from(tourStops)
		.where(eq(tourStops.assetId, assetId))
		.orderBy(asc(tourStops.rank))
}

// Rewrites ranks to 1..n in the given order. Two passes (negative first) so the
// `(asset_id, rank)` unique constraint never sees a transient duplicate.
export async function renumber(tx: Tx, orderedIds: string[]) {
	for (const [index, id] of orderedIds.entries()) {
		await tx
			.update(tourStops)
			.set({ rank: -(index + 1) })
			.where(eq(tourStops.id, id))
	}
	for (const [index, id] of orderedIds.entries()) {
		await tx
			.update(tourStops)
			.set({ rank: index + 1 })
			.where(eq(tourStops.id, id))
	}
}

type Promoted = {
	kind: 'promoted'
	row: typeof poiAssignments.$inferSelect
	poi: typeof pointsOfInterest.$inferSelect
}
export type AdvanceResult =
	| Promoted
	// The gesture was already applied (a resend), or the server made the same passage.
	| { kind: 'existing'; row: typeof poiAssignments.$inferSelect }
	// The Tournée changed under the gesture (POI removed, Dépêche replaced by the PC).
	| { kind: 'abandoned' }
	// The active Dépêche hasn't arrived: the gesture is refused.
	| { kind: 'notArrived' }
	| { kind: 'noStop' }
	| { kind: 'poiMissing' }
	// The departure was already used: the Moyen's last Dépêche is no longer the one it left.
	| { kind: 'stale' }

export interface AdvanceRequest {
	assetId: string
	operationId: string
	// The crew's own gesture needs no « J'ai vu » (same door rule as `poiAssignment.assign`).
	acknowledged: boolean
	// When the new Dépêche starts: now for a gesture, the departure reading for the server.
	startedAt: Date
	// The server's passage only (`tour-departure.ts`).
	departure?: Departure
	gesture?: ReplayedGesture
}

export interface Departure {
	// The arrived Dépêche the Moyen left. Anything newer means this departure has already
	// served (or a gesture got there first).
	leftDispatchId: string
	// The departure reading: only a POI planned by then moves on alone.
	at: Date
	// Re-read under the lock: the option, the Operation's status, Pause and Hors service.
	stillAllowed: (tx: Tx) => Promise<boolean>
}

// Whether the departure still holds once the Moyen is locked.
async function departureHolds(tx: Tx, assetId: string, departure: Departure): Promise<boolean> {
	if (!(await departure.stillAllowed(tx))) return false
	const [latest] = await tx
		.select({ id: poiAssignments.id })
		.from(poiAssignments)
		.where(eq(poiAssignments.assetId, assetId))
		.orderBy(desc(poiAssignments.createdAt))
		.limit(1)
	return latest?.id === departure.leftDispatchId
}

// Locks the Moyen, then says whether the advance may go and from what.
async function prepareAdvance(tx: Tx, request: AdvanceRequest) {
	await lockAssetDispatch(tx, request.assetId) // The lock every Dépêche write takes

	const { gesture } = request
	const replayed = gesture ? await replayOutcome(tx, request.assetId, gesture) : null
	if (replayed) return replayed
	if (request.departure && !(await departureHolds(tx, request.assetId, request.departure))) {
		return { kind: 'stale' } as const
	}
	const [active] = await tx
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.assetId, request.assetId), isNull(poiAssignments.endedAt)))
	if (active && !active.arrivedAt) return { kind: 'notArrived' } as const

	const stops = await stopsOf(tx, request.assetId)
	const plannedBy = request.departure?.at
	const next = gesture
		? stops.find((stop) => stop.poiId === gesture.poiId)
		: plannedBy
			? stops.find((stop) => stop.createdAt <= plannedBy)
			: stops[0]
	if (!next) return gesture ? abandoned : ({ kind: 'noStop' } as const)
	const rest = stops.filter((stop) => stop !== next)
	const [poi] = await tx.select().from(pointsOfInterest).where(eq(pointsOfInterest.id, next.poiId))
	if (!poi) return { kind: 'poiMissing' } as const
	return { kind: 'ready', active, next, rest, poi } as const
}

export async function advanceTour(request: AdvanceRequest): Promise<AdvanceResult> {
	return db.transaction(async (tx) => {
		const prepared = await prepareAdvance(tx, request)
		if (prepared.kind !== 'ready') return prepared
		const { active, next, rest, poi } = prepared

		// An arrived-but-open dispatch is closed first, like `assign` does.
		if (active) await endActiveDispatch(tx, request.assetId)
		await tx.delete(tourStops).where(eq(tourStops.id, next.id))
		await renumber(
			tx,
			rest.map((row) => row.id),
		)
		const [row] = await tx
			.insert(poiAssignments)
			.values({
				id: request.gesture?.id ?? generateId(),
				operationId: request.operationId,
				poiId: poi.id,
				assetId: request.assetId,
				startedAt: request.startedAt,
				...(request.acknowledged ? { acknowledgedAt: request.startedAt } : {}),
			})
			.returning()
		if (!row) throw new Error('advanceTour: insert returned nothing')
		return { kind: 'promoted', row, poi }
	})
}

// One Journal entry per gesture, targeting the Moyen so the resolver (push/resolve-
// recipients.ts) can tell its crew, unless the author is part of it.
// `actorId` is null for the server's own passage fed by a Tracker reading.
export function logTourGesture(params: {
	operationId: string
	actorId: string | null
	assetId: string
	assetName: string
	description: string
}) {
	logSystemEvent({
		operationId: params.operationId,
		actorId: params.actorId,
		code: 'TOUR_UPDATED',
		description: `Tournée de ${params.assetName} : ${params.description}`,
		visibility: 'OPERATION',
		targetType: 'asset',
		targetId: params.assetId,
		targetLabel: params.assetName,
	})
	emitTourChanged(params.operationId)
}
