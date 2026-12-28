// Écrire et purger les Mesures du téléphone. Server-only.
import { db, lt, phoneMeasures } from '@faufil/db'
import { type SdkPositionMeasure, generateId, isPhoneMeasured, serverConfig } from '@faufil/domain'

export const PHONE_MEASURE_RETENTION_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** La personne est-elle mesurée, d'après `PHONE_MEASURES_USERS` (vide = personne) ? */
export function isPhoneMeasuredUser(userId: string): boolean {
	return isPhoneMeasured(serverConfig().phoneMeasuresUsers, userId)
}

export interface PositionMeasureInput {
	userId: string
	operationId: string
	readings: readonly {
		capturedAt: Date
		measure: SdkPositionMeasure
		batteryLevel: number | null
	}[]
}

/**
 * Une ligne `position` par position acceptée, avec ce que le SDK y joint. Un lot renvoyé
 * ne crée pas de doublon (index unique `(user_id, captured_at)` des lignes `position`).
 */
export async function recordPositionMeasures(input: PositionMeasureInput): Promise<void> {
	if (input.readings.length === 0 || !isPhoneMeasuredUser(input.userId)) return
	await db
		.insert(phoneMeasures)
		.values(
			input.readings.map(({ capturedAt, measure, batteryLevel }) => ({
				id: generateId(),
				userId: input.userId,
				operationId: input.operationId,
				source: 'position' as const,
				capturedAt,
				batteryLevel,
				...measure,
			})),
		)
		.onConflictDoNothing()
}

/**
 * Lancé sans l'attendre depuis l'enregistrement des positions : une erreur ici ne fait
 * jamais échouer ni attendre une position, elle est seulement journalisée.
 */
export function recordPositionMeasuresInBackground(
	input: PositionMeasureInput,
	record: (input: PositionMeasureInput) => Promise<void> = recordPositionMeasures,
): void {
	Promise.resolve()
		.then(() => record(input))
		.catch((error: unknown) => {
			console.warn('[phone-measures] position measures not written', error)
		})
}

/** Efface les mesures reçues il y a plus de `retentionDays`. Une ligne pile à la limite reste. */
export async function purgeExpiredPhoneMeasures(
	now: Date = new Date(),
	retentionDays: number = PHONE_MEASURE_RETENTION_DAYS,
): Promise<number> {
	const cutoff = new Date(now.getTime() - retentionDays * DAY_MS)
	const deleted = await db
		.delete(phoneMeasures)
		.where(lt(phoneMeasures.receivedAt, cutoff))
		.returning({ id: phoneMeasures.id })
	return deleted.length
}
