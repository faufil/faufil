import { and, assetPositionHistory, db, eq, lt } from '@faufil/db'

// Whether a Moyen reported in an Operation before `before`: « Jour précédent » of
// its « Trajets » tab has something to show.
export async function hasReadingBefore(params: {
	operationId: string
	assetId: string
	before: Date
}): Promise<boolean> {
	const rows = await db
		.select({ id: assetPositionHistory.id })
		.from(assetPositionHistory)
		.where(
			and(
				eq(assetPositionHistory.operationId, params.operationId),
				eq(assetPositionHistory.assetId, params.assetId),
				lt(assetPositionHistory.capturedAt, params.before),
			),
		)
		.limit(1)
	return rows.length > 0
}
