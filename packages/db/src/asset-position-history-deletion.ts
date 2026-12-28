import { inArray } from 'drizzle-orm'

import type { db } from './db'
import { assetPositionHistory, assets, operations } from './schema'

// `asset_position_history` has no `ON DELETE CASCADE` (migration 0122): every
// deletion of a Moyen or an Opération goes through here first, in the same transaction.
//
// The rows are deleted by `asset_id` alone, the `segmentby` column of the compressed
// chunks, with the values in the query (an unnamed statement, so a custom plan). TimescaleDB
// then drops whole compressed batches without decompressing a single row. Filtering on
// `operation_id` too would decompress the batches of those Moyens to check each row, and a
// busy Opération has more than the 100 000 rows `max_tuples_decompressed_per_dml_transaction`
// allows.

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Well under Postgres's 65 535 bind parameters, and a plan that stays small.
const BATCH = 500

export async function deleteAssetPositionHistory(
	tx: Transaction,
	assetIds: readonly string[],
): Promise<void> {
	for (let start = 0; start < assetIds.length; start += BATCH) {
		const batch = assetIds.slice(start, start + BATCH)
		await tx.delete(assetPositionHistory).where(inArray(assetPositionHistory.assetId, batch))
	}
}

// Locks the Moyens before reading their history away: a position computed meanwhile waits
// for the transaction instead of landing a row that would block the deletion.
export async function deleteAssetsPositionHistory(
	tx: Transaction,
	assetIds: readonly string[],
): Promise<void> {
	if (assetIds.length === 0) return
	const locked = await tx
		.select({ id: assets.id })
		.from(assets)
		.where(inArray(assets.id, [...assetIds]))
		.for('update')
	await deleteAssetPositionHistory(
		tx,
		locked.map((row) => row.id),
	)
}

// The history of every Moyen of these Opérations. The Opérations are locked first, so no
// Moyen is added to them before they go.
export async function deleteOperationsPositionHistory(
	tx: Transaction,
	operationIds: readonly string[],
): Promise<void> {
	if (operationIds.length === 0) return
	const ids = [...operationIds]
	await tx
		.select({ id: operations.id })
		.from(operations)
		.where(inArray(operations.id, ids))
		.for('update')
	const operationAssets = await tx
		.select({ id: assets.id })
		.from(assets)
		.where(inArray(assets.operationId, ids))
		.for('update')
	await deleteAssetPositionHistory(
		tx,
		operationAssets.map((row) => row.id),
	)
}
