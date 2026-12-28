// One lock per subject, taken by every path that ends and opens an
// Affectation or a Dépêche, so two simultaneous gestures run one after the other
// and the second sees what the first did. Without it, both read "no active row",
// both end nothing and both insert. The partial unique indexes on `assignments`
// and `poi_assignments` refuse what a path that forgets the lock would still let
// through.
import { and, assets, assignments, eq, inArray, isNull, poiAssignments, sql } from '@faufil/db'

import type { Tx } from './tour-advance'

// An Affectation's subject is the person in the Operation. An advisory lock rather
// than a row lock: someone with no Moyen yet has no row to lock. Re-entrant within
// the transaction, so a helper may take it again.
export async function lockPersonAssignment(tx: Tx, operationId: string, userId: string) {
	await tx.execute(
		sql`select pg_advisory_xact_lock(hashtext(${`assignment:${operationId}:${userId}`}))`,
	)
}

// Ends the person's active Affectation in the Operation and returns the Moyen they
// left, or null. Call under `lockPersonAssignment`.
export async function endActiveAssignment(
	tx: Tx,
	operationId: string,
	userId: string,
): Promise<string | null> {
	const [ended] = await tx
		.update(assignments)
		.set({ endedAt: sql`now()` })
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
		.returning({ assetId: assignments.assetId })
	return ended?.assetId ?? null
}

// A Dépêche's subject is the Moyen: its row is locked (the lock `tour-advance.ts`
// already took). Several Moyens are locked in id order, so two gestures on the same
// set never wait on each other in a circle.
export async function lockAssetDispatch(tx: Tx, assetIds: string | readonly string[]) {
	const ids = [...new Set(typeof assetIds === 'string' ? [assetIds] : assetIds)].sort()
	if (ids.length === 0) return
	await tx
		.select({ id: assets.id })
		.from(assets)
		.where(inArray(assets.id, ids))
		.orderBy(assets.id)
		// Not `update`: an `assignments` insert's foreign-key check onto the Moyen still goes.
		.for('no key update')
}

// Ends the Moyen's active Dépêche, if any. Call under `lockAssetDispatch`.
export async function endActiveDispatch(tx: Tx, assetId: string, at: Date = new Date()) {
	await tx
		.update(poiAssignments)
		.set({ endedAt: at })
		.where(and(eq(poiAssignments.assetId, assetId), isNull(poiAssignments.endedAt)))
}
