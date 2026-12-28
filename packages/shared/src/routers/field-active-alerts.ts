// The open or acknowledged Alertes of the caller's Moyen (a SOS, later
// a missed Check-in...), so the phone shows "SOS envoyé" and the persistent
// notification can say so from the already-persisted blob. Beside `field.ts` to keep
// that router under its size ratchet.
import { alerts, and, db, eq, isNull, ne, soloOutings } from '@faufil/db'
import { alertCauseSchema, alertStateSchema, soloOutingSchema } from '@faufil/domain'
import { z } from 'zod'

export const activeAlertsSchema = z.array(
	z.object({
		id: z.string().uuid(),
		cause: alertCauseSchema,
		state: alertStateSchema,
		openedAt: z.date(),
	}),
)

// The caller's active Sortie en solo (null when none), so the phone
// shows its deadline and asks « Tout va bien ? » from the already-persisted blob.
export const activeSoloOutingSchema = soloOutingSchema.nullable()

export async function fetchActiveSoloOuting(
	userId: string,
	operationId: string,
): Promise<z.infer<typeof activeSoloOutingSchema>> {
	const [row] = await db
		.select()
		.from(soloOutings)
		.where(
			and(
				eq(soloOutings.userId, userId),
				eq(soloOutings.operationId, operationId),
				isNull(soloOutings.endedAt),
			),
		)
	return row ?? null
}

export async function fetchActiveAlerts(
	assetId: string,
): Promise<z.infer<typeof activeAlertsSchema>> {
	return db
		.select({ id: alerts.id, cause: alerts.cause, state: alerts.state, openedAt: alerts.openedAt })
		.from(alerts)
		.where(and(eq(alerts.assetId, assetId), ne(alerts.state, 'closed')))
		.orderBy(alerts.openedAt)
}
