import type { AssetPosition } from '@faufil/domain'

import { reportBackgroundFailure } from './background-task'
import {
	recomputePoiAssignmentForManuallyMovedDispatchedAsset,
	recomputePoiAssignmentsForManuallyMovedTarget,
} from './poi-assignment-routing'
import { emitAssetPositionUpdated } from './realtime-events'

// What follows a manual position that moved its Moyen (`position.setManualPosition`, and a
// position relayed by SMS): the map hears it, and the routes it changes recompute.
export function afterManualPositionMoved(saved: AssetPosition, organizationId: string): void {
	emitAssetPositionUpdated(saved, organizationId)

	// A manual placement is deliberate, not GPS noise: every dispatch
	// whose destination is this Asset recomputes, no distance threshold. Fire-and-forget,
	// like every other route recomputation trigger.
	const ids = { assetId: saved.assetId }
	recomputePoiAssignmentsForManuallyMovedTarget(saved.assetId, {
		lat: saved.lat,
		lon: saved.lon,
	}).catch((error) => reportBackgroundFailure('position.recompute-moved-target', ids, error))

	// And if this Asset is itself dispatched, its own route recomputes
	// too (it now starts elsewhere). Both fire when it is dispatched *and* a target.
	recomputePoiAssignmentForManuallyMovedDispatchedAsset(saved.assetId).catch((error) =>
		reportBackgroundFailure('position.recompute-moved-dispatched', ids, error),
	)
}
