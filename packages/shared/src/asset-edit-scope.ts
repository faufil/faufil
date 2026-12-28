import { assets, db, eq } from '@faufil/db'

import { requireOperationEditScope } from './authorization'
import { requireEntityInOperation } from './db-helpers'

// Same gate as asset.update: moving a Moyen on the map is an edit action
// scoped to that Asset's Organization. The Asset must also belong to the
// Operation the caller names, since the write lands under that `operationId`. An
// Asset of another Operation answers NOT_FOUND, like every other write scope check.
export async function requireAssetEditScopeInOperation(
	session: Parameters<typeof requireOperationEditScope>[0],
	assetId: string,
	operationId: string,
) {
	const existing = await requireEntityInOperation(
		db.select().from(assets).where(eq(assets.id, assetId)),
		operationId,
	)
	await requireOperationEditScope(session, existing.operationId, existing.organizationId)
	return existing
}
