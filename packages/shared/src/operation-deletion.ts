// Deleting an Opération or a Moyen deletes its position history first, by Moyen
// (`deleteOperationsPositionHistory`, in @faufil/db, says why). The rest still goes by
// cascade.
import {
	and,
	assets,
	type db,
	deleteAssetsPositionHistory,
	deleteOperationsPositionHistory,
	eq,
	inArray,
	not,
	operations,
	organizations,
} from '@faufil/db'

import {
	deleteTrainingCharacterAccounts,
	ownedTrainingOperationIds,
	trainingCharacterUserIds,
} from './training-characters'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// A Personnage lives in one Operation, its account goes with it.
export async function deleteOperation(tx: Transaction, operationId: string): Promise<void> {
	const characters = await trainingCharacterUserIds(tx, operationId)
	await deleteOperationsPositionHistory(tx, [operationId])
	await tx.delete(operations).where(eq(operations.id, operationId))
	await deleteTrainingCharacterAccounts(tx, characters)
}

export async function deleteAsset(tx: Transaction, assetId: string): Promise<void> {
	await deleteAssetsPositionHistory(tx, [assetId])
	await tx.delete(assets).where(eq(assets.id, assetId))
}

// Deleting an Organization (organization-deletion.ts). Its Moyens go with the row, by
// cascade; their position history first. There is none left in practice: the Moyens of a shared Operation keep the row ('emptied'), those
// of an owned one went with it.
export async function deleteOrganizationRow(
	tx: Transaction,
	organizationId: string,
): Promise<void> {
	const ownAssets = await tx
		.select({ id: assets.id })
		.from(assets)
		.where(eq(assets.organizationId, organizationId))
	await deleteAssetsPositionHistory(
		tx,
		ownAssets.map((row) => row.id),
	)
	await tx.delete(organizations).where(eq(organizations.id, organizationId))
}

// The Operations an Organization owns alone go; those it shares stay, without an owner.
// A training Operation created through `/v1` goes even
// when shared, so its Personnages go with the Organization.
export async function removeOwnedOperations(
	tx: Transaction,
	organizationId: string,
	shared: string[],
): Promise<void> {
	const owned = eq(operations.owningOrganizationId, organizationId)
	const trainingIds = await ownedTrainingOperationIds(tx, organizationId)
	const kept = shared.filter((id) => !trainingIds.has(id))
	const removed = await tx
		.select({ id: operations.id })
		.from(operations)
		.where(kept.length === 0 ? owned : and(owned, not(inArray(operations.id, kept))))
	for (const { id } of removed) await deleteOperation(tx, id)
	await tx.update(operations).set({ owningOrganizationId: null }).where(owned)
}
