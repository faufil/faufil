// The zone théorique of one Moyen, merged into the `routing` router
// (routing.ts is at its size limit). The server reads the last position and computes its
// age itself, so a client cannot ask for an arbitrary isochrone. Same read right as
// position.listCurrent.
import { and, assetPositions, assetStatusDefinitions, assetTypes, assets, db, eq } from '@faufil/db'
import { reachableAreaResultSchema } from '@faufil/domain'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { createObserverThrottle } from '../observer-rate-limit'
import { reachableAreaService } from '../reachable-area'
import { protectedProcedure, router } from '../trpc'
import { estimateMaxMinutesByProfile } from './position-estimate-policy'

// Hovering Moyens on the map asks for one zone each, so this has its
// own budget, separate from routing.coverage.
const throttleObserver = createObserverThrottle(60_000, 30)

export const routingReachableAreaRouter = router({
	reachableArea: protectedProcedure
		.input(z.object({ operationId: z.string().uuid(), assetId: z.string().uuid() }))
		.output(reachableAreaResultSchema)
		.query(async ({ ctx, input }) => {
			const { role } = await requireOperationMembership(ctx.session, input.operationId)
			throttleObserver(role, ctx.session.user.id)
			const [row] = await db
				.select({
					lat: assetPositions.lat,
					lon: assetPositions.lon,
					speed: assetPositions.speed,
					lastCapturedAt: assetPositions.lastCapturedAt,
					profile: assetTypes.profile,
					statusCode: assetStatusDefinitions.code,
				})
				.from(assetPositions)
				.innerJoin(assets, eq(assets.id, assetPositions.assetId))
				.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
				.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
				.where(
					and(
						eq(assetPositions.assetId, input.assetId),
						eq(assetPositions.operationId, input.operationId),
					),
				)
			if (!row) return { status: 'none' as const }
			const maxMinutesByProfile = await estimateMaxMinutesByProfile(input.operationId)
			const { assetId } = input
			return reachableAreaService.compute({ ...row, assetId, now: new Date(), maxMinutesByProfile })
		}),
})
