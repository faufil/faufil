// L'App Terrain demande si elle doit mesurer, puis envoie ses Mesures du
// téléphone. Écrites seulement pendant le suivi : une ligne hors Affectation, pendant une
// Pause ou après la clôture de l'Opération est écartée, comme une position.
import { db, phoneMeasures } from '@faufil/db'
import {
	type PhoneMeasureRow,
	clockOffsetMs,
	generateId,
	ingestPhoneMeasuresInputSchema,
	phoneMeasureRowSchema,
} from '@faufil/domain'
import { z } from 'zod'

import { wasCapturedAfterClosure } from '../operation-ingest-window'
import { isPhoneMeasuredUser } from '../phone-measure'
import {
	resolveAssetPauseIntervals,
	resolveReportTarget,
	wasCapturedDuringPause,
} from '../position-report'
import { createRateLimiter, rateLimitByUser } from '../rate-limit'
import { protectedProcedure, router } from '../trpc'

// L'app envoie au plus une fois par minute ; 10 laissent passer ses nouvelles tentatives.
const ingestLimiter = createRateLimiter({ windowMs: 60_000, max: 10 })

function groupByOperation(rows: readonly unknown[]) {
	const byOperation = new Map<string, PhoneMeasureRow[]>()
	for (const candidate of rows) {
		const row = phoneMeasureRowSchema.safeParse(candidate)
		if (!row.success) continue
		const group = byOperation.get(row.data.operationId)
		if (group) group.push(row.data)
		else byOperation.set(row.data.operationId, [row.data])
	}
	return byOperation
}

/** Les lignes d'une Opération que le suivi de position aurait acceptées. */
async function trackedRows(userId: string, operationId: string, rows: PhoneMeasureRow[]) {
	const target = await resolveReportTarget(userId, operationId)
	if (target.outcome !== 'accepted') return []
	const pauses = await resolveAssetPauseIntervals(target.assetId)
	return rows.filter(
		(row) =>
			!wasCapturedAfterClosure(target.closedAt, row.capturedAt) &&
			!wasCapturedDuringPause(pauses, row.capturedAt),
	)
}

export const phoneMeasureRouter = router({
	// Dit à l'app si elle doit mesurer : réduire `PHONE_MEASURES_USERS` ne demande pas de
	// nouvelle version de l'app.
	config: protectedProcedure
		.output(z.object({ measure: z.boolean() }))
		.query(({ ctx }) => ({ measure: isPhoneMeasuredUser(ctx.session.user.id) })),

	// Jusqu'à 500 lignes `phone`. Répond le dernier numéro de séquence gardé (écrit, ou déjà
	// là) : l'app peut oublier tout ce qui le précède.
	ingest: protectedProcedure
		.use(rateLimitByUser(ingestLimiter))
		.input(ingestPhoneMeasuresInputSchema)
		.output(
			z.object({ lastSeq: z.number().int().nullable(), kept: z.number(), discarded: z.number() }),
		)
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id
			if (!isPhoneMeasuredUser(userId)) {
				return { lastSeq: null, kept: 0, discarded: input.rows.length }
			}
			const offsetMs = clockOffsetMs(new Date(), input.sentAt)
			const byOperation = groupByOperation(input.rows)

			const kept: PhoneMeasureRow[] = []
			for (const [operationId, rows] of byOperation) {
				kept.push(...(await trackedRows(userId, operationId, rows)))
			}
			if (kept.length > 0) {
				await db
					.insert(phoneMeasures)
					.values(
						kept.map(({ operationId, ...row }) => ({
							...row,
							id: generateId(),
							userId,
							operationId,
							source: 'phone' as const,
							clockOffsetMs: offsetMs,
						})),
					)
					.onConflictDoNothing()
			}
			const lastSeq = kept.length > 0 ? Math.max(...kept.map((row) => row.seq)) : null
			return { lastSeq, kept: kept.length, discarded: input.rows.length - kept.length }
		}),
})
