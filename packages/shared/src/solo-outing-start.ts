// The checks `soloOuting.start` runs before creating a Sortie en
// solo, split out of the router to keep its mutation readable.
import { and, assets, assignments, db, eq, isNull, operations } from '@faufil/db'
import { NO_ACTIVE_ASSIGNMENT_MESSAGE } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

// Who the Sortie protects: the crew member holding the Moyen now.
async function activeCrewOf(assetId: string) {
	const [row] = await db
		.select({ userId: assignments.userId })
		.from(assignments)
		.where(and(eq(assignments.assetId, assetId), isNull(assignments.endedAt)))
	return row?.userId ?? null
}

async function ownActiveAsset(userId: string, operationId: string) {
	const [row] = await db
		.select({ assetId: assignments.assetId })
		.from(assignments)
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
	return row?.assetId ?? null
}

// The Operation a Sortie starts on: Sortie en solo allowed, Operation open.
export async function requireSoloOutingOperation(operationId: string) {
	const [operation] = await db
		.select({
			status: operations.status,
			enabled: operations.soloOutingEnabled,
			interval: operations.soloCheckInIntervalMinutes,
			grace: operations.soloGraceMinutes,
			signalLost: operations.soloSignalLostMinutes,
			noMovementEnabled: operations.soloNoMovementEnabled,
			noMovementMinutes: operations.soloNoMovementMinutes,
		})
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	if (!operation.enabled) {
		throw new TRPCError({ code: 'FORBIDDEN', message: 'Solo outing is disabled on this Operation' })
	}
	if (operation.status !== 'ACTIVE') {
		throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Operation is not active' })
	}
	return operation
}

// Whose Sortie and on which Moyen: an Admin/Éditeur naming a Moyen starts it for the
// crew member holding it; anyone else starts their own, on their own Moyen.
export async function resolveOutingTarget(
	callerId: string,
	operationId: string,
	requestedAssetId: string | undefined,
	isPc: boolean,
): Promise<{ assetId: string; userId: string }> {
	if (requestedAssetId && isPc) {
		const [asset] = await db
			.select({ operationId: assets.operationId })
			.from(assets)
			.where(eq(assets.id, requestedAssetId))
		if (asset?.operationId !== operationId) throw new TRPCError({ code: 'NOT_FOUND' })
		const crew = await activeCrewOf(requestedAssetId)
		if (!crew) {
			throw new TRPCError({
				code: 'PRECONDITION_FAILED',
				message: 'No crew member holds this Asset',
			})
		}
		return { assetId: requestedAssetId, userId: crew }
	}
	const own = await ownActiveAsset(callerId, operationId)
	if (!own) {
		throw new TRPCError({ code: 'FORBIDDEN', message: NO_ACTIVE_ASSIGNMENT_MESSAGE })
	}
	if (requestedAssetId && requestedAssetId !== own) throw new TRPCError({ code: 'FORBIDDEN' })
	return { assetId: own, userId: callerId }
}
