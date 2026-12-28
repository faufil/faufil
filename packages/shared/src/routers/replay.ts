import {
	and,
	assetPositionHistory,
	assignments,
	db,
	eq,
	gt,
	isNull,
	lte,
	max,
	or,
	users,
} from '@faufil/db'
import { z } from 'zod'

import { requireOperationRole } from '../authorization'
import { REPLAY_ROLES, replayTrackProcedure } from '../replay-track'
import { protectedProcedure, router } from '../trpc'

// « Remontée dans le temps ». Reconstruit l'état d'une Opération à un
// instant T depuis History (aucune nouvelle capture) : position dernière connue
// ≤ T par Moyen, et armement (User↔Asset) actif à T. Le rejeu est un outil de
// coordination/analyse — restreint à Admin/Éditeur/Membre, délibérément plus
// étroit que la lecture de la carte live (qui inclut l'Observateur).
export const replayRouter = router({
	track: replayTrackProcedure,
	stateAt: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				// `z.coerce.date()`, pas `z.date()` — ce package ne configure aucun
				// transformer superjson (cf. `position.listHistory`), donc un `Date`
				// client traverse le fil en chaîne JSON ; seul un appelant in-process
				// (jamais un vrai HTTP) passe une vraie instance `Date`.
				at: z.coerce.date(),
			}),
		)
		.output(
			z.object({
				positions: z.array(
					z.object({
						assetId: z.string().uuid(),
						lat: z.number(),
						lon: z.number(),
						heading: z.number().nullable(),
						speed: z.number().nullable(),
						computedAt: z.date(),
					}),
				),
				crew: z.array(
					z.object({
						assetId: z.string().uuid(),
						userId: z.string(),
						userName: z.string(),
					}),
				),
			}),
		)
		.query(async ({ ctx, input }) => {
			// ACTEUR: Membre parity (every gate a Membre passes, Acteur passes).
			await requireOperationRole(ctx.session, input.operationId, [...REPLAY_ROLES])

			// Position dernière connue ≤ T par Moyen (fonction en escalier) :
			// le `computedAt` le plus récent ≤ T par Moyen, puis jointure sur
			// la ligne d'historique correspondante pour récupérer lat/lon/heading. Un
			// Moyen sans aucun échantillon ≤ T ne ressort pas (il n'était pas encore
			// suivi) — pas d'interpolation, on n'invente aucune position.
			const latestByAsset = db
				.select({
					assetId: assetPositionHistory.assetId,
					maxComputedAt: max(assetPositionHistory.computedAt).as('max_computed_at'),
				})
				.from(assetPositionHistory)
				.where(
					and(
						eq(assetPositionHistory.operationId, input.operationId),
						lte(assetPositionHistory.computedAt, input.at),
					),
				)
				.groupBy(assetPositionHistory.assetId)
				.as('latest_by_asset')

			const positionRows = await db
				.select({
					assetId: assetPositionHistory.assetId,
					lat: assetPositionHistory.lat,
					lon: assetPositionHistory.lon,
					heading: assetPositionHistory.heading,
					speed: assetPositionHistory.speed,
					computedAt: assetPositionHistory.computedAt,
				})
				.from(assetPositionHistory)
				.innerJoin(
					latestByAsset,
					and(
						eq(assetPositionHistory.assetId, latestByAsset.assetId),
						eq(assetPositionHistory.computedAt, latestByAsset.maxComputedAt),
					),
				)
				.where(eq(assetPositionHistory.operationId, input.operationId))

			// Deux recomputes au même `computedAt` à la milliseconde près (extrêmement
			// improbable, mais possible) donneraient deux lignes pour le même Moyen —
			// on garde la première rencontrée, un Moyen n'a qu'une position à T.
			const positionByAsset = new Map<string, (typeof positionRows)[number]>()
			for (const row of positionRows) {
				if (!positionByAsset.has(row.assetId)) positionByAsset.set(row.assetId, row)
			}

			// Armement actif à T : `startedAt ≤ T AND (endedAt IS NULL OR endedAt > T)`
			// — une Assignment close n'est pas supprimée, elle est datée (History),
			// donc l'équipage passé est directement interrogeable.
			const crew = await db
				.select({
					assetId: assignments.assetId,
					userId: users.id,
					userName: users.name,
				})
				.from(assignments)
				.innerJoin(users, eq(users.id, assignments.userId))
				.where(
					and(
						eq(assignments.operationId, input.operationId),
						lte(assignments.startedAt, input.at),
						or(isNull(assignments.endedAt), gt(assignments.endedAt, input.at)),
					),
				)

			return { positions: Array.from(positionByAsset.values()), crew }
		}),
})
