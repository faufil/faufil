// `poiAssignment.assign`'s two lookups that happen before any write: where the dispatch goes,
// and whether a client-fixed id is a replay of a dispatch already made.
import { assetPositions, assets, db, eq, poiAssignments, pointsOfInterest } from '@faufil/db'
import { TRPCError } from '@trpc/server'

export interface DispatchDestination {
	operationId: string
	destinationName: string
	destination: { lat: number | null; lon: number | null }
}

async function resolvePoiDestination(poiId: string): Promise<DispatchDestination> {
	const [poi] = await db.select().from(pointsOfInterest).where(eq(pointsOfInterest.id, poiId))
	if (!poi) throw new TRPCError({ code: 'NOT_FOUND' })
	return {
		operationId: poi.operationId,
		destinationName: poi.name,
		destination: { lat: poi.lat, lon: poi.lon },
	}
}

// A moving target Asset: its last known position, or none yet.
async function resolveTargetAssetDestination(
	targetAssetId: string,
	assetId: string,
): Promise<DispatchDestination> {
	if (targetAssetId === assetId) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'An Asset cannot be dispatched to itself' })
	}
	const [targetAsset] = await db.select().from(assets).where(eq(assets.id, targetAssetId))
	if (!targetAsset) throw new TRPCError({ code: 'NOT_FOUND' })
	const [targetPosition] = await db
		.select()
		.from(assetPositions)
		.where(eq(assetPositions.assetId, targetAssetId))
	return {
		operationId: targetAsset.operationId,
		destinationName: targetAsset.name,
		destination: targetPosition
			? { lat: targetPosition.lat, lon: targetPosition.lon }
			: { lat: null, lon: null },
	}
}

// The destination is polymorphic; `createPoiAssignmentInputSchema`'s refine guarantees
// exactly one of poiId/targetAssetId is set.
export function resolveDispatchDestination(input: {
	poiId?: string
	targetAssetId?: string
	assetId: string
}): Promise<DispatchDestination> {
	if (input.poiId !== undefined) return resolvePoiDestination(input.poiId)
	return resolveTargetAssetDestination(input.targetAssetId as string, input.assetId)
}

// A client-fixed id makes a resend the same dispatch, like poi.create's
// `id`. Read under the Moyen's lock (`tx`) so a simultaneous resend finds it.
export async function findDispatchReplay(
	tx: Pick<typeof db, 'select'>,
	id: string | undefined,
	operationId: string,
): Promise<typeof poiAssignments.$inferSelect | undefined> {
	if (!id) return undefined
	const [existing] = await tx.select().from(poiAssignments).where(eq(poiAssignments.id, id))
	if (!existing) return undefined
	// A supplied id that collides with a POI Assignment of another Operation is NOT a replay —
	// refuse rather than return it, same guard as poi.create's own.
	if (existing.operationId !== operationId) {
		throw new TRPCError({ code: 'CONFLICT', message: 'POI Assignment id already used elsewhere.' })
	}
	return existing
}
