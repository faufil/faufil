// The self-service asset switch that replaced the removed Asset
// Change Request entity. Extracted out of routers/assignment.ts (which stays
// responsible for auth/toggle checks and the tRPC input/output schemas) to
// keep that router file under the size ratchet — same "router stays
// thin, logic lives beside it" precedent as temporary-asset.ts.

import { assetStatusDefinitions, assets, assignments, db, eq, users } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { ASSET_NOT_AVAILABLE, resolveCallerScope } from './asset-self-service-list'

import { insertReturning } from './db-helpers'
import { emitAssignmentChanged, emitAssignmentSelfChanged } from './realtime-events'
import { endActiveAssignment, lockPersonAssignment } from './subject-locks'
import { logSystemEvent } from './system-journal'
import { cleanupOrphanedTemporaryAsset } from './temporary-asset'
import { reportTemporaryAssetCleanup } from './temporary-asset-report'

// The self-service door that replaces the removed Asset Change Request's
// `create`+`approve` pair: no PC approval step, the switch is immediate.
// Same "close active, open new" shape as `assignment.assign` (only the
// caller's own Assignment is touched, never anyone else already on either
// Asset), and the same three obligations `assign` already discharges that
// the old `approve` never did — a Journal entry, the `assignment.changed`
// realtime push, and (new here) an informative, no-action PC toast via
// `assignment.selfChanged`. Caller (routers/assignment.ts) has already
// checked the role floor and the `selfServiceAssetChangeEnabled` toggle.
export async function changeMyAsset(operationId: string, userId: string, targetAssetId: string) {
	const [targetAsset] = await db
		.select({
			id: assets.id,
			name: assets.name,
			operationId: assets.operationId,
			organizationId: assets.organizationId,
			archivedAt: assets.archivedAt,
			isReserved: assetStatusDefinitions.isReserved,
			statusCode: assetStatusDefinitions.code,
		})
		.from(assets)
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(eq(assets.id, targetAssetId))
	if (!targetAsset || targetAsset.operationId !== operationId || targetAsset.archivedAt) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: ASSET_NOT_AVAILABLE })
	}
	// Undispatchable if reserved (out_of_service) or `unavailable` (a
	// recoverable pause; non-reserved but off-limits as a target).
	if (targetAsset.isReserved || targetAsset.statusCode === 'unavailable') {
		throw new TRPCError({ code: 'BAD_REQUEST', message: ASSET_NOT_AVAILABLE })
	}

	const result = await db.transaction(async (tx) => {
		// Two simultaneous calls by the same person must leave a single
		// active Assignment. Without a starting Asset there is no row for the
		// UPDATE below to serialize on, so both would insert: lock the
		// (Operation, person) pair, then read the scope under the lock.
		await lockPersonAssignment(tx, operationId, userId)
		const { currentAsset, organizationId } = await resolveCallerScope(tx, operationId, userId)
		if (targetAsset.id === currentAsset?.id) {
			throw new TRPCError({ code: 'BAD_REQUEST', message: 'Already assigned to this Asset' })
		}
		if (!organizationId || targetAsset.organizationId !== organizationId) {
			throw new TRPCError({ code: 'BAD_REQUEST', message: ASSET_NOT_AVAILABLE })
		}

		await endActiveAssignment(tx, operationId, userId)

		const id = generateId()
		const row = await insertReturning(
			tx
				.insert(assignments)
				.values({ id, operationId, userId, assetId: targetAssetId })
				.returning(),
		)

		// The caller just vacated `currentAsset`; clean it up if it was a
		// temporary Moyen now carrying no crew (same helper `assign` runs, same
		// "inside this transaction" placement).
		const temporaryAssetCleanup = currentAsset
			? await cleanupOrphanedTemporaryAsset(tx, currentAsset.id)
			: null
		return { row, currentAsset, temporaryAssetCleanup }
	})

	const [user] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId))
	const actorName = user?.name ?? userId
	const fromAssetName = result.currentAsset?.name ?? null
	// Unlike `assign`'s own "Léa → VL-3" (written by the PC,
	// which already knows where it dispatched from), a switch names both
	// Moyens: the PC has no other way to learn where it came from. A first
	// Asset has no origin, so it reads like `assign`'s.
	logSystemEvent({
		operationId,
		actorId: userId,
		code: 'ASSIGNMENT_CHANGED',
		description: fromAssetName
			? `${actorName} : ${fromAssetName} → ${targetAsset.name}.`
			: `${actorName} → ${targetAsset.name}.`,
		visibility: 'OPERATION',
		targetType: 'asset',
		targetId: targetAsset.id,
		targetLabel: targetAsset.name,
	})
	emitAssignmentChanged({
		operationId: result.row.operationId,
		userId: result.row.userId,
		assetId: result.row.assetId,
	})
	emitAssignmentSelfChanged({
		operationId,
		userId,
		userName: actorName,
		fromAssetName,
		toAssetName: targetAsset.name,
	})
	reportTemporaryAssetCleanup(operationId, userId, result.temporaryAssetCleanup)
	return { ...result.row, temporaryAssetCleanup: result.temporaryAssetCleanup }
}
