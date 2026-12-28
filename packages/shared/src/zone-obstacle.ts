import {
	and,
	db,
	eq,
	exists,
	importBatches,
	inArray,
	isNotNull,
	isNull,
	not,
	or,
	zones,
} from '@faufil/db'

// The one rule for "a Zone that blocks a route", read by the itinerary of a
// Dépêche (`poi-assignment-route-compute.ts`), the Tournées (`tour-routes.ts`) and the
// Répartition (`distribution-planner.ts`). The map's `zone.list` uses the shown half
// of it: an archived Zone, or one of an archived Lot d'import, is
// neither on the map nor in the way.

// Shown on the map: not archived by `importBatch.delete`, and its Lot (if any) not archived.
export function zoneIsShown() {
	const batchIsArchived = db
		.select({ id: importBatches.id })
		.from(importBatches)
		.where(and(eq(importBatches.id, zones.importBatchId), isNotNull(importBatches.archivedAt)))
	return and(
		isNull(zones.archivedAt),
		or(isNull(zones.importBatchId), not(exists(batchIsArchived))),
	)
}

// An obstacle: a shown, active (not `levé`) `interdite` Zone of the Operation.
export function zoneIsObstacle(operationId: string) {
	return and(
		eq(zones.operationId, operationId),
		eq(zones.type, 'interdite'),
		eq(zones.status, 'actif'),
		zoneIsShown(),
	)
}

export function loadObstacleZones(operationId: string) {
	return db.select().from(zones).where(zoneIsObstacle(operationId))
}

// The obstacles among some Zones: a just-edited one, or those of a created or restored Lot.
export function loadObstacleZonesAmong(
	operationId: string,
	among: { zoneIds: string[] } | { importBatchId: string },
) {
	const filter =
		'zoneIds' in among
			? inArray(zones.id, among.zoneIds)
			: eq(zones.importBatchId, among.importBatchId)
	return db
		.select()
		.from(zones)
		.where(and(zoneIsObstacle(operationId), filter))
}
