// What the existing gestures (direct Dépêche, status change, POI edit
// or removal, Moyen removal, Operation closing) do to a Tournée, so none undoes one in
// silence. Every effect writes a `TOUR_UPDATED` Journal entry targeting the Moyen, which
// is what notifies its crew («Tournée mise à jour»).
import {
	and,
	assetStatusDefinitions,
	assets,
	db,
	eq,
	inArray,
	isNull,
	poiAssignments,
	tourStops,
} from '@faufil/db'
import { generateId } from '@faufil/domain'

import { reportBackgroundFailure } from './background-task'
import { reorderTour } from './distribution-planner'
import { emitTourChanged } from './realtime-events'
import { type Tx, logTourGesture, renumber, stopsOf } from './tour-advance'

async function assetOf(assetId: string) {
	const [asset] = await db.select().from(assets).where(eq(assets.id, assetId))
	return asset
}

// The Tournée's `TOUR_UPDATED` entry. Exported for a caller logging after commit.
export async function logTourNotice(assetId: string, actorId: string | null, description: string) {
	const asset = await assetOf(assetId)
	if (!asset) return
	logTourGesture({
		operationId: asset.operationId,
		actorId,
		assetId: asset.id,
		assetName: asset.name,
		description,
	})
}

// «Détour»: a direct Dépêche on a Moyen that has planned POIs replaces its head; the old
// head, if it hadn't been reached yet, becomes the first planned POI (pinned: it is the
// Moyen's own commitment, a Répartition must not move it away). The new destination
// leaves the Moyen's planned POIs, a POI being in a single place at a time. Runs before
// the current Dépêche is ended. A Moyen with no planned POI behaves as it always did.
//
// Returns the Journal notice instead of writing it: the caller logs it once its
// transaction commits, with the rest of the Dépêche's tail. Null with no planned POI.
export async function keepTourAroundDirectDispatch(
	tx: Tx,
	params: { assetId: string; operationId: string; newPoiId: string | null },
): Promise<string | null> {
	const stops = await stopsOf(tx, params.assetId)
	if (stops.length === 0) return null
	const [head] = await tx
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.assetId, params.assetId), isNull(poiAssignments.endedAt)))

	let remaining = stops
	if (params.newPoiId) {
		const reached = stops.find((stop) => stop.poiId === params.newPoiId)
		if (reached) {
			await tx.delete(tourStops).where(eq(tourStops.id, reached.id))
			remaining = stops.filter((stop) => stop.id !== reached.id)
		}
	}
	const demoted = head?.poiId && !head.arrivedAt && head.poiId !== params.newPoiId ? head : null
	if (demoted?.poiId) {
		const id = generateId()
		await tx.insert(tourStops).values({
			id,
			operationId: params.operationId,
			assetId: params.assetId,
			poiId: demoted.poiId,
			rank: (stops.at(-1)?.rank ?? 0) + 1,
			pinned: true,
			createdByUserId: null,
		})
		await renumber(tx, [id, ...remaining.map((stop) => stop.id)])
		return 'détour, le point en cours redevient le premier POI planifié.'
	}
	if (remaining.length !== stops.length) {
		await renumber(
			tx,
			remaining.map((stop) => stop.id),
		)
	}
	return 'ordre mis à jour.'
}

// Moyen out of service or removed from the Operation: its planned POIs become free again.
export async function freeTourOf(
	assetId: string,
	actorId: string,
	reason: string,
): Promise<number> {
	const deleted = await db
		.delete(tourStops)
		.where(eq(tourStops.assetId, assetId))
		.returning({ id: tourStops.id })
	if (deleted.length > 0) {
		await logTourNotice(assetId, actorId, `${reason} (${deleted.length} POI libérés).`)
	}
	return deleted.length
}

// A status written on a Moyen: `out_of_service` frees its Tournée, a Pause keeps it.
export async function applyStatusToTour(assetId: string, actorId: string): Promise<void> {
	const [row] = await db
		.select({ code: assetStatusDefinitions.code })
		.from(assets)
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(eq(assets.id, assetId))
	if (row?.code === 'out_of_service') await freeTourOf(assetId, actorId, 'Moyen hors service')
}

export async function isPaused(assetId: string): Promise<boolean> {
	const [row] = await db
		.select({ code: assetStatusDefinitions.code })
		.from(assets)
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(eq(assets.id, assetId))
	return row?.code === 'unavailable'
}

// POIs deleted or archived: they leave their Tournée, which is then reordered in place.
// Call it before the POIs go (a hard delete would cascade the stops away unseen).
export async function removePoisFromTours(poiIds: string[], actorId: string): Promise<void> {
	if (poiIds.length === 0) return
	const affected = await db.select().from(tourStops).where(inArray(tourStops.poiId, poiIds))
	if (affected.length === 0) return
	const assetIds = [...new Set(affected.map((stop) => stop.assetId))]
	await db.transaction(async (tx) => {
		await tx.delete(tourStops).where(
			inArray(
				tourStops.id,
				affected.map((stop) => stop.id),
			),
		)
		for (const assetId of assetIds) {
			const rest = await stopsOf(tx, assetId)
			await renumber(
				tx,
				rest.map((stop) => stop.id),
			)
		}
	})
	for (const assetId of assetIds) {
		const count = affected.filter((stop) => stop.assetId === assetId).length
		await reorderQuietly(assetId)
		await logTourNotice(assetId, actorId, `${count} POI retiré(s) (supprimé ou archivé).`)
	}
}

// A planned POI moved or flagged dangerous: its Tournée is reordered, head frozen, no POI
// handed to another Moyen.
export async function reorderTourOfPoi(
	poiId: string,
	actorId: string,
	what: string,
): Promise<void> {
	const [stop] = await db.select().from(tourStops).where(eq(tourStops.poiId, poiId))
	if (!stop) return
	const status = await reorderQuietly(stop.assetId)
	if (status === 'reordered')
		await logTourNotice(stop.assetId, actorId, `ordre recalculé (${what}).`)
	// Same order, new itinerary: clients must refetch `tour.list`.
	else emitTourChanged(stop.operationId)
}

async function reorderQuietly(assetId: string) {
	try {
		return (await reorderTour(assetId)).status
	} catch (error) {
		reportBackgroundFailure('tour.reorder', { assetId }, error)
		return 'unavailable' as const
	}
}

// The Operation is closed: its Tournées close with it (planned POIs freed). Dépêches follow
// the existing rule.
export async function closeToursOfOperation(
	operationId: string,
	actorId: string | null,
): Promise<void> {
	const deleted = await db
		.delete(tourStops)
		.where(eq(tourStops.operationId, operationId))
		.returning({ assetId: tourStops.assetId })
	const perAsset = new Map<string, number>()
	for (const row of deleted) perAsset.set(row.assetId, (perAsset.get(row.assetId) ?? 0) + 1)
	for (const [assetId, count] of perAsset) {
		await logTourNotice(assetId, actorId, `tournée close avec l'Opération (${count} POI libérés).`)
	}
}
