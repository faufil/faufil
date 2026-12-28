import { assets, db, eq, operationMembers, users } from '@faufil/db'

import { assertOperationKeepsAdminTx } from './only-admin'
import type { OperationMemberRow } from './operation-member-lookup'
import { emitAssignmentChanged } from './realtime-events'
import { emitStreamAccessChanged } from './stream-access'
import { endActiveAssignment, lockPersonAssignment } from './subject-locks'
import { logSystemEvent } from './system-journal'
import { cleanupOrphanedTemporaryAsset } from './temporary-asset'
import { reportTemporaryAssetCleanup } from './temporary-asset-report'

// The person also leaves their Moyen in the same transaction, or the App Terrain
// (following `assignment.myCurrent`) keeps sending its position; the ended row stays as
// history, then `assignment.unassign`'s Journal line, event and temporary-Moyen cleanup.
// A Solo Outing in progress is left as `unassign` leaves it. Never the only Admin.
export async function removeOperationMember(
	actorId: string,
	member: OperationMemberRow,
): Promise<void> {
	const { operationId, userId } = member
	const ended = await db.transaction(async (tx) => {
		await assertOperationKeepsAdminTx(tx, operationId, userId)
		// An `assign` racing the removal waits, then finds no membership.
		await lockPersonAssignment(tx, operationId, userId)
		await tx.delete(operationMembers).where(eq(operationMembers.id, member.id))
		const assetId = await endActiveAssignment(tx, operationId, userId)
		if (!assetId) return null
		const [asset] = await tx
			.select({ name: assets.name })
			.from(assets)
			.where(eq(assets.id, assetId))
		const cleanup = await cleanupOrphanedTemporaryAsset(tx, assetId)
		return { assetId, assetName: asset?.name ?? assetId, cleanup }
	})
	emitStreamAccessChanged(userId) // Their open streams end
	if (!ended) return

	const [user] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId))
	logSystemEvent({
		operationId,
		actorId,
		code: 'ASSIGNMENT_CHANGED',
		description: `${user?.name ?? userId} retiré de ${ended.assetName}.`,
		visibility: 'OPERATION',
		targetType: 'asset',
		targetId: ended.assetId,
		targetLabel: ended.assetName,
	})
	emitAssignmentChanged({ operationId, userId, assetId: ended.assetId })
	reportTemporaryAssetCleanup(operationId, actorId, ended.cleanup)
}
