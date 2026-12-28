// The two Moyen counters of the instance overview, split out of instance-stats.ts
// by the file size ratchet.
import { and, assetPositions, assets, count, db, eq, gte, isNull, operations } from '@faufil/db'

// A Moyen counts only while its Operation is ACTIVE, the rule the Organizations
// table of the same page applies (instance-organization-adoption.ts): with a closed
// Operation, the two numbers used to differ.
const liveOperationOfAsset = and(
	eq(operations.id, assets.operationId),
	eq(operations.status, 'ACTIVE'),
)

// Every non-archived Asset of an ACTIVE Operation. An archived one (`asset.archive`)
// has already left the active Moyen list, so it shouldn't count as "how many Moyens exist
// right now" any more than it counts in that list.
export function countLiveAssets() {
	return db
		.select({ total: count() })
		.from(assets)
		.innerJoin(operations, liveOperationOfAsset)
		.where(isNull(assets.archivedAt))
}

// A Moyen counts as fresh when its current-state `asset_positions` projection
// (one row per Asset) was last recomputed within `freshSince`: the same row
// the map reads for "perdu de vue", so this counter answers "is it live on the map right
// now", not "did it ever report". Joined back to `assets` so an archived Asset's stale
// projection row never counts.
export function countFreshLiveAssets(freshSince: Date) {
	return db
		.select({ total: count() })
		.from(assetPositions)
		.innerJoin(assets, eq(assets.id, assetPositions.assetId))
		.innerJoin(operations, liveOperationOfAsset)
		.where(and(isNull(assets.archivedAt), gte(assetPositions.lastCapturedAt, freshSince)))
}
