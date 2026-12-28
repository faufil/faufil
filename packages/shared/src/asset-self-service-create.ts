// « Créer mon moyen »: someone with no Moyen creates a temporary one and
// joins it. Same rules as choosing a first Moyen; the caller
// (routers/assignment.ts) has already checked the role floor and the
// `selfServiceAssetChangeEnabled` toggle. Operation, Organization and person come
// from the session, never from the input.

import { db, eq, users } from '@faufil/db'
import { TRPCError } from '@trpc/server'

import { resolveCallerScope } from './asset-self-service-list'
import { emitAssetCreated, emitAssignmentChanged } from './realtime-events'
import { requireOpenOperation } from './require-open-operation'
import { lockPersonAssignment } from './subject-locks'
import { logSystemEvent } from './system-journal'
import { createTemporaryAssetForUserTx, soleOrganizationTeamId } from './temporary-asset'

export const ALREADY_HAS_ASSET = 'Already assigned to an Asset'
export const NO_ORGANIZATION = 'No Organization in this Operation'

export async function createMyAsset(
	operationId: string,
	userId: string,
	input: { name: string; assetTypeId: string },
) {
	await requireOpenOperation(operationId)

	const result = await db.transaction(async (tx) => {
		// Same lock as `changeMyAsset`: two simultaneous calls (or a choice and a
		// creation) by the same person leave a single Moyen and a single Assignment.
		await lockPersonAssignment(tx, operationId, userId)
		const { currentAsset, organizationId } = await resolveCallerScope(tx, operationId, userId)
		if (currentAsset) throw new TRPCError({ code: 'BAD_REQUEST', message: ALREADY_HAS_ASSET })
		if (!organizationId) throw new TRPCError({ code: 'BAD_REQUEST', message: NO_ORGANIZATION })

		return createTemporaryAssetForUserTx(tx, {
			operationId,
			organizationId,
			userId,
			teamId: await soleOrganizationTeamId(tx, operationId, organizationId),
			name: input.name,
			assetTypeId: input.assetTypeId,
		})
	})

	const [user] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId))
	const { asset, assignment } = result
	const target = { targetType: 'asset', targetId: asset.id, targetLabel: asset.name } as const
	logSystemEvent({
		operationId,
		actorId: userId,
		code: 'ASSET_CREATED',
		description: `${asset.name} créé.`,
		visibility: 'OPERATION',
		...target,
	})
	logSystemEvent({
		operationId,
		actorId: userId,
		code: 'ASSIGNMENT_CHANGED',
		description: `${user?.name ?? userId} → ${asset.name}.`,
		visibility: 'OPERATION',
		...target,
	})
	// After commit: a rolled-back transaction never leaks a phantom Moyen.
	emitAssetCreated(asset)
	emitAssignmentChanged({ operationId, userId, assetId: assignment.assetId })
	return assignment
}
