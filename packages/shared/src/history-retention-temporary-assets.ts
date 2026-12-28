// The retention sweep's part for temporary Moyens. A temporary Moyen
// is created under its person's name, so emptying `user_id` alone leaves the track
// nominative: every temporary Moyen of the Operation, archived included, is renamed
// « Moyen temporaire N » by `renameTemporaryAssets`.
import {
	ANONYMOUS_TEMPORARY_ASSET_NAME_SQL,
	and,
	assets,
	db,
	eq,
	isNotNull,
	operations,
	renameTemporaryAssets,
	sql,
} from '@faufil/db'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Already anonymous names are skipped by `renameTemporaryAssets`.
export async function renameOperationTemporaryAssets(
	tx: Transaction,
	operationId: string,
): Promise<number> {
	const rows = await tx
		.select({ id: assets.id })
		.from(assets)
		.where(and(eq(assets.operationId, operationId), eq(assets.temporary, true)))
	return renameTemporaryAssets(
		tx,
		rows.map((row) => row.id),
	)
}

// The one-off catch-up, with no migration: an Operation stamped anonymized that still
// has a temporary Moyen under a name the rename never wrote. Once renamed it no longer
// matches, so a later sweep finds nothing here.
async function loadOperationsToCatchUp(): Promise<string[]> {
	const rows = await db
		.selectDistinct({ id: operations.id })
		.from(operations)
		.innerJoin(assets, eq(assets.operationId, operations.id))
		.where(
			and(
				isNotNull(operations.historyAnonymizedAt),
				eq(assets.temporary, true),
				sql`${assets.name} !~ ${ANONYMOUS_TEMPORARY_ASSET_NAME_SQL}`,
			),
		)
	return rows.map((row) => row.id)
}

// One transaction per Operation, like the sweep. Returns how many were caught up.
export async function catchUpTemporaryAssetNames(): Promise<number> {
	let caughtUp = 0
	for (const operationId of await loadOperationsToCatchUp()) {
		await db.transaction(async (tx) => {
			await renameOperationTemporaryAssets(tx, operationId)
		})
		caughtUp++
	}
	return caughtUp
}
