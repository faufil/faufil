// What the closure window names before an Admin confirms: the Moyens still in a
// Sortie en solo, and the Alertes still open or taken. The closure stays possible.
import { alerts, and, assets, db, eq, isNull, ne, soloOutings } from '@faufil/db'
import { alertCauseSchema } from '@faufil/domain'
import { z } from 'zod'

export const operationCloseWarningsSchema = z.object({
	soloOutings: z.array(z.object({ id: z.string().uuid(), assetName: z.string() })),
	alerts: z.array(
		z.object({ id: z.string().uuid(), assetName: z.string(), cause: alertCauseSchema }),
	),
})
export type OperationCloseWarnings = z.infer<typeof operationCloseWarningsSchema>

export async function operationCloseWarnings(operationId: string): Promise<OperationCloseWarnings> {
	const [outingRows, alertRows] = await Promise.all([
		db
			.select({ id: soloOutings.id, assetName: assets.name })
			.from(soloOutings)
			.innerJoin(assets, eq(assets.id, soloOutings.assetId))
			.where(and(eq(soloOutings.operationId, operationId), isNull(soloOutings.endedAt)))
			.orderBy(assets.name),
		db
			.select({ id: alerts.id, assetName: assets.name, cause: alerts.cause })
			.from(alerts)
			.innerJoin(assets, eq(assets.id, alerts.assetId))
			.where(and(eq(alerts.operationId, operationId), ne(alerts.state, 'closed')))
			.orderBy(alerts.openedAt),
	])
	return { soloOutings: outingRows, alerts: alertRows }
}
