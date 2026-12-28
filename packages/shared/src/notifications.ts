// Seam for the "notification" half of §5.3's "Demande de rendu à un point" — deliberately
// separate from the POI Assignment router so the delivery mechanism can be swapped later
// without touching the assign flow (grilling decision: in-app only this jalon, but easy to
// upgrade to real push).
//
// This jalon, delivery IS the App Terrain's existing polling of `poiAssignment.myCurrent`
// (same pattern as `assignment.myCurrent`) — a real Asset↔POI row appearing is itself the
// notification. `notifyPoiAssignment` below only emits on an event bus (same
// `createEventBus` primitive as `messageEventBus`/`realtimeEventBus`), which today has no
// subscriber. Wiring a real FCM/APNs sender later is a matter of subscribing to this event
// (`poiAssignmentEventBus.iterate('poiAssignment.created')`, resolve device tokens for the
// Asset's crew via `assignments`, send) — no change needed at the `assign` call site.

import type { PoiAssignment } from '@faufil/domain'
import { createEventBus } from '@faufil/realtime'

export const poiAssignmentEventBus = createEventBus<{
	// `destinationName` replaces the POI-only `poiName`: the dispatched Asset's
	// destination is now either a POI's name or another Asset's name.
	'poiAssignment.created': PoiAssignment & { destinationName: string; assetName: string }
}>()

export function notifyPoiAssignment(
	assignment: PoiAssignment & { destinationName: string; assetName: string },
): void {
	poiAssignmentEventBus.emit('poiAssignment.created', assignment)
}
