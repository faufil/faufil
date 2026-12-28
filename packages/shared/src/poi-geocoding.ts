// reverse-geocode a POI's coordinates into a readable address, off the
// critical path: the POI is committed, broadcast and returned to the caller first;
// this runs after, fire-and-forget from `routers/poi.ts` (`create` unconditionally,
// `update` only when `lat`/`lon` actually changed — see each call site's own
// comment), same precedent as the route-recompute triggers in
// `poi-assignment-routing.ts`. Always writes, even to `null`: a recompute must
// discard a now-stale address rather than leave the previous coordinates' answer
// looking current (same "unconditional on a deliberate coordinate edit" reasoning
// as `recomputePoiAssignmentsForMovedPoi`).
import { db, eq, pointsOfInterest } from '@faufil/db'

import { geocodingProvider } from './geocoding'
import { emitPoiUpdated } from './realtime-events'

export async function computeAndStoreReverseGeocode(
	poiId: string,
	coords: { lat: number; lon: number },
): Promise<void> {
	const result = await geocodingProvider.reverse(coords)
	const address = result.status === 'ok' ? result.address : null

	const [row] = await db
		.update(pointsOfInterest)
		.set({ address })
		.where(eq(pointsOfInterest.id, poiId))
		.returning()
	// The POI may have been deleted while this was in flight — nothing left to
	// update or broadcast.
	if (!row) return
	// The address "apparaît après coup" — re-emit so both apps pick
	// it up live, the same way a POI Assignment route lands after its own
	// fire-and-forget compute.
	emitPoiUpdated(row)
}
