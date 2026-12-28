import { z } from 'zod'

// Une Alerte, cinq causes, un seul chemin. États : ouverte, prise en
// charge, close. « Lever » = fermer à la main ; « déclencher » = ouvrir.
export const alertCauseSchema = z.enum([
	'sos',
	'check_in_missed',
	'signal_lost',
	'battery_low',
	'no_movement',
])
export type AlertCause = z.infer<typeof alertCauseSchema>

export const alertStateSchema = z.enum(['open', 'acknowledged', 'closed'])
export type AlertState = z.infer<typeof alertStateSchema>

export const alertCloseReasonSchema = z.enum([
	'lifted',
	'news_received',
	'recharged',
	'outing_ended',
])
export type AlertCloseReason = z.infer<typeof alertCloseReasonSchema>

export const alertSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
	// L'équipier concerné ; null une fois son compte supprimé.
	userId: z.string().nullable(),
	cause: alertCauseSchema,
	state: alertStateSchema,
	openedAt: z.date(),
	acknowledgedAt: z.date().nullable(),
	acknowledgedBy: z.string().nullable(),
	closedAt: z.date().nullable(),
	// Null avec `closedAt` posé : fermeture par le serveur.
	closedBy: z.string().nullable(),
	closeReason: alertCloseReasonSchema.nullable(),
	escalatedAt: z.date().nullable(),
	// Dernière position connue du Moyen, copiée à l'ouverture.
	lastLat: z.number().nullable(),
	lastLon: z.number().nullable(),
	lastCapturedAt: z.date().nullable(),
	lastBatteryLevel: z.number().int().nullable(),
	soloOutingId: z.string().uuid().nullable(),
})
export type Alert = z.infer<typeof alertSchema>

// Une Alerte compte tant qu'elle n'est pas close : ouverte ou prise en charge.
export function isAlertActive(alert: Pick<Alert, 'state'>): boolean {
	return alert.state !== 'closed'
}
