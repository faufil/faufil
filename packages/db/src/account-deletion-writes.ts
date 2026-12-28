// The writes that come before Better Auth deletes the User row, in
// one transaction: the temporary Moyens lose the person's name, the live
// Assignment ends, the API keys and the Phone Measures go. `account-deletion.ts` runs the guard first.

import { and, eq, isNull, ne, notExists } from 'drizzle-orm'

import { db } from './db'
import { apiKeys, assets, assignments, phoneMeasures } from './schema'
import { type Transaction, renameTemporaryAssets } from './temporary-asset-rename'

// A live Assignment is ended rather than left open. The row itself stays
// (it is History, and the FK's SET NULL keeps it once the User goes), but a crew slot
// that is still *active* with nobody in it would show the Moyen as crewed by an
// anonymous ghost on every roster. Stamping `endedAt` closes it as history instead.
async function endActiveAssignments(tx: Transaction, userId: string): Promise<void> {
	await tx
		.update(assignments)
		.set({ endedAt: new Date() })
		.where(and(eq(assignments.userId, userId), isNull(assignments.endedAt)))
}

// The temporary Moyens the person crewed, read while `assignments.user_id`
// still names them. One another person still crews keeps its name: it is theirs now.
async function temporaryAssetsCrewedBy(tx: Transaction, userId: string): Promise<string[]> {
	const others = tx
		.select({ id: assignments.id })
		.from(assignments)
		.where(
			and(
				eq(assignments.assetId, assets.id),
				isNull(assignments.endedAt),
				ne(assignments.userId, userId),
			),
		)
	const rows = await tx
		.selectDistinct({ id: assets.id })
		.from(assets)
		.innerJoin(assignments, eq(assignments.assetId, assets.id))
		.where(and(eq(assignments.userId, userId), eq(assets.temporary, true), notExists(others)))
	return rows.map((row) => row.id)
}

export async function applyAccountDeletionWrites(userId: string): Promise<void> {
	await db.transaction(async (tx) => {
		// Before the Assignments end: the query reads who still crews the Moyen.
		await renameTemporaryAssets(tx, await temporaryAssetsCrewedBy(tx, userId))
		await endActiveAssignments(tx, userId)
		// `api_keys.reference_id` is polymorphic (no FK), so the cascade the other
		// auth tables get from `users` has to be done by hand: a deleted account must not
		// leave a live key behind.
		await tx.delete(apiKeys).where(eq(apiKeys.referenceId, userId))
		// Les Mesures du téléphone n'ont pas de clé vers `users` : effacées ici,
		// sur-le-champ. Sans la personne, elles n'expliquent plus rien.
		await tx.delete(phoneMeasures).where(eq(phoneMeasures.userId, userId))
	})
}
