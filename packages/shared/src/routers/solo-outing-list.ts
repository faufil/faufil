import { and, assetPositions, assets, db, eq, isNull, soloOutings, users } from '@faufil/db'
import { soloOutingSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { checkInDueAt } from '../solo-outing-watch-causes'
import { protectedProcedure } from '../trpc'
import { canRespondToAlerts } from './alert-field'

// A Sortie en solo in progress, with what the App Terrain's Alertes tab shows: the
// person (null once their account is deleted), the Moyen, the deadline the server holds,
// and the Moyen's last known position.
const activeSoloOutingSchema = soloOutingSchema.extend({
	userName: z.string().nullable(),
	assetName: z.string(),
	// An announced absence of network pushes the deadline back.
	checkInDueAt: z.date(),
	lastLat: z.number().nullable(),
	lastLon: z.number().nullable(),
})

// The Operation's active Sorties, nearest deadline first. Read by
// whoever answers the Alertes (Admin, Éditeur, Responsable d'alerte); the others are
// refused. One query for the names, not one per row.
export const listActiveSoloOutings = protectedProcedure
	.input(z.object({ operationId: z.string().uuid() }))
	.output(z.array(activeSoloOutingSchema))
	.query(async ({ ctx, input }) => {
		const { role } = await requireOperationMembership(ctx.session, input.operationId)
		if (!(await canRespondToAlerts(input.operationId, ctx.session.user.id, role))) {
			throw new TRPCError({ code: 'FORBIDDEN' })
		}
		const rows = await db
			.select({
				outing: soloOutings,
				userName: users.name,
				assetName: assets.name,
				lastLat: assetPositions.lat,
				lastLon: assetPositions.lon,
			})
			.from(soloOutings)
			.innerJoin(assets, eq(assets.id, soloOutings.assetId))
			.leftJoin(users, eq(users.id, soloOutings.userId))
			.leftJoin(assetPositions, eq(assetPositions.assetId, soloOutings.assetId))
			.where(and(eq(soloOutings.operationId, input.operationId), isNull(soloOutings.endedAt)))
		return rows
			.map(({ outing, ...names }) => ({ ...outing, ...names, checkInDueAt: checkInDueAt(outing) }))
			.sort((a, b) => a.checkInDueAt.getTime() - b.checkInDueAt.getTime())
	})
