// Les Mesures du téléphone dans le rejeu d'un Suivi : lues autour de
// l'intervalle, pour l'écart d'horloge de chaque lancement et la cause des trous.
import { and, asc, db, eq, gte, lte, phoneMeasures } from '@faufil/db'
import type { ReplayMeasure } from '@faufil/domain'
import { z } from 'zod'

/** Marge lue de chaque côté : la mesure d'avant un trou du début, celle d'après un trou de la fin. */
const AROUND_MS = 10 * 60_000

const gapCauseSchema = z.enum(['appStopped', 'phoneAsleep', 'noNetwork', 'stationary', 'unknown'])

export const replayEpisodeSchema = z.discriminatedUnion('kind', [
	z.object({
		kind: z.literal('gap'),
		from: z.date(),
		to: z.date(),
		seconds: z.number(),
		cause: gapCauseSchema,
	}),
	z.object({
		kind: z.literal('burst'),
		receivedAt: z.date(),
		from: z.date(),
		to: z.date(),
		pointCount: z.number().int(),
		maxLagSeconds: z.number(),
	}),
	z.object({
		kind: z.literal('spacedSending'),
		from: z.date(),
		to: z.date(),
		burstCount: z.number().int(),
		medianIntervalSeconds: z.number(),
	}),
	z.object({
		kind: z.literal('slowSending'),
		from: z.date(),
		to: z.date(),
		pointCount: z.number().int(),
		maxLagSeconds: z.number(),
	}),
	z.object({ kind: z.literal('noNetwork'), from: z.date(), to: z.date(), seconds: z.number() }),
])

export const replayMeasureSchema = z.object({
	source: z.enum(['position', 'phone']),
	capturedAt: z.date(),
	receivedAt: z.date(),
	batteryLevel: z.number().nullable(),
	isCharging: z.boolean().nullable(),
	network: z.string().nullable(),
	signal: z.number().nullable(),
	powerSaver: z.boolean().nullable(),
	appState: z.string().nullable(),
	screenOn: z.boolean().nullable(),
	soloOutingActive: z.boolean().nullable(),
	activity: z.string().nullable(),
	activityConfidence: z.number().nullable(),
	isMoving: z.boolean().nullable(),
	altitude: z.number().nullable(),
	odometer: z.number().nullable(),
	event: z.string().nullable(),
	exitReason: z.string().nullable(),
	uptimeMs: z.number().nullable(),
	awakeUptimeMs: z.number().nullable(),
	launchId: z.string().nullable(),
	seq: z.number().nullable(),
	clockOffsetMs: z.number().nullable(),
	osVersion: z.string().nullable(),
	appVersion: z.string().nullable(),
})

export const clockOffsetSchema = z.object({
	launchId: z.string(),
	from: z.date(),
	offsetMs: z.number(),
})

/** Les mesures de la personne dans l'Opération, autour de l'intervalle. Une balise sans personne n'en a pas. */
export async function loadReplayMeasures(
	person: { operationId: string; userId: string | null },
	interval: { from: Date; to: Date },
): Promise<(z.infer<typeof replayMeasureSchema> & ReplayMeasure)[]> {
	if (!person.userId) return []
	const rows = await db
		.select()
		.from(phoneMeasures)
		.where(
			and(
				eq(phoneMeasures.userId, person.userId),
				eq(phoneMeasures.operationId, person.operationId),
				gte(phoneMeasures.capturedAt, new Date(interval.from.getTime() - AROUND_MS)),
				lte(phoneMeasures.capturedAt, new Date(interval.to.getTime() + AROUND_MS)),
			),
		)
		.orderBy(asc(phoneMeasures.capturedAt), asc(phoneMeasures.id))
	return rows.map(({ id: _id, userId: _userId, operationId: _operationId, ...measure }) => measure)
}
