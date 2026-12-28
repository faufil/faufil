// Mesures du téléphone : ce que le serveur accepte, ce qu'il tire d'une
// position du SDK, et qui est mesuré. Fonctions pures.
import { z } from 'zod'

export const PHONE_NETWORKS = ['none', 'wifi', '2g', '3g', '4g', '5g', 'cellular', 'other'] as const
export type PhoneNetwork = (typeof PHONE_NETWORKS)[number]

/** Au plus 500 lignes par envoi de l'app. */
export const PHONE_MEASURE_BATCH_MAX = 500

/** Une ligne `phone` écrite par l'app. Tout est facultatif sauf l'heure, le lancement et le numéro. */
export const phoneMeasureRowSchema = z.object({
	operationId: z.string().uuid(),
	capturedAt: z.coerce.date(),
	launchId: z.string().min(1).max(64),
	seq: z.number().int().nonnegative(),
	batteryLevel: z.number().int().min(0).max(100).nullish(),
	isCharging: z.boolean().nullish(),
	network: z.enum(PHONE_NETWORKS).nullish(),
	signal: z.number().int().min(0).max(4).nullish(),
	powerSaver: z.boolean().nullish(),
	appState: z.enum(['foreground', 'background']).nullish(),
	screenOn: z.boolean().nullish(),
	soloOutingActive: z.boolean().nullish(),
	activity: z.string().max(32).nullish(),
	activityConfidence: z.number().int().min(0).max(100).nullish(),
	isMoving: z.boolean().nullish(),
	altitude: z.number().finite().nullish(),
	odometer: z.number().finite().nonnegative().nullish(),
	event: z.string().max(32).nullish(),
	exitReason: z.string().max(64).nullish(),
	uptimeMs: z.number().int().nonnegative().nullish(),
	awakeUptimeMs: z.number().int().nonnegative().nullish(),
	osVersion: z.string().max(64).nullish(),
	appVersion: z.string().max(64).nullish(),
})
export type PhoneMeasureRow = z.infer<typeof phoneMeasureRowSchema>

/**
 * L'envoi de l'app. Les lignes restent `unknown` : chacune est validée seule, une ligne
 * invalide n'emporte pas ses voisines.
 */
export const ingestPhoneMeasuresInputSchema = z.object({
	sentAt: z.coerce.date(),
	rows: z.array(z.unknown()).max(PHONE_MEASURE_BATCH_MAX),
})

export { isPhoneMeasured, parsePhoneMeasuresUsers } from './phone-measure-users'

/** Heure du serveur moins heure du téléphone à l'envoi, en millisecondes. */
export function clockOffsetMs(serverNow: Date, phoneSentAt: Date): number {
	return serverNow.getTime() - phoneSentAt.getTime()
}

/** Ce que le SDK joint déjà à une position, lu champ par champ : un champ mal formé donne null. */
export interface SdkPositionMeasure {
	isCharging: boolean | null
	isMoving: boolean | null
	activity: string | null
	activityConfidence: number | null
	event: string | null
	odometer: number | null
	altitude: number | null
}

function record(value: unknown): Record<string, unknown> {
	return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}
const bool = (value: unknown) => (typeof value === 'boolean' ? value : null)
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null)
const str = (value: unknown) =>
	typeof value === 'string' && value.length > 0 && value.length <= 32 ? value : null

export function sdkPositionMeasure(location: unknown): SdkPositionMeasure {
	const raw = record(location)
	const activity = record(raw.activity)
	const confidence = num(activity.confidence)
	return {
		isCharging: bool(record(raw.battery).is_charging),
		isMoving: bool(raw.is_moving),
		activity: str(activity.type),
		activityConfidence:
			confidence !== null && confidence >= 0 && confidence <= 100 ? Math.round(confidence) : null,
		event: str(raw.event),
		odometer: num(raw.odometer),
		altitude: num(record(raw.coords).altitude),
	}
}
