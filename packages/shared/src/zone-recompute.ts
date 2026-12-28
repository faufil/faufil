import { reportBackgroundFailure } from './background-task'
import { recomputeAssignmentsCrossingZones } from './poi-assignment-routing'
import { emitZoneBatchChanged } from './realtime-events'
import { loadObstacleZonesAmong } from './zone-obstacle'

// A Zone that is now an obstacle (`zone-obstacle.ts`) can cross a route
// already computed for an active POI Assignment; recompute those (fire-and-forget).
// A Zone that no longer blocks anything needs no recompute: the next one
// reads the obstacles again and the route goes through.
export function recomputeIfObstacleZones(
	operationId: string,
	among: Parameters<typeof loadObstacleZonesAmong>[1],
) {
	loadObstacleZonesAmong(operationId, among)
		.then((obstacles) =>
			recomputeAssignmentsCrossingZones(
				operationId,
				obstacles.map((zone) => zone.geometry),
			),
		)
		.catch((error) =>
			reportBackgroundFailure('zone.recompute-crossing', { among: JSON.stringify(among) }, error),
		)
}

// A Lot's Zones are back on the map (created or restored): tell the clients, reroute.
export function zonesOfBatchShown(operationId: string, importBatchId: string) {
	emitZoneBatchChanged(operationId)
	recomputeIfObstacleZones(operationId, { importBatchId })
}

export function recomputeIfBlockingZone(row: { id: string; operationId: string }) {
	recomputeIfObstacleZones(row.operationId, { zoneIds: [row.id] })
}

// A rename or a new Zone Type changes nothing on the ground; a new kind or shape may.
export function changesObstacle(
	before: { type: string; geometry: unknown },
	after: { type: string; geometry: unknown },
) {
	return (
		before.type !== after.type || JSON.stringify(before.geometry) !== JSON.stringify(after.geometry)
	)
}
