// The Zone d'accès tab of « Mesurer », merged into `mapMeasure`.
import { mapMeasureAccessAreasInputSchema, mapMeasureAccessAreasResultSchema } from '@faufil/domain'

import { measureAccessAreas } from '../map-measure-access-areas'
import { createRateLimiter, rateLimitByUser } from '../rate-limit'
import { protectedProcedure, router } from '../trpc'
import { requireMeasureAccess } from './map-measure-access'

// Per person. The app asks again while a zone is `pending`, at most every few seconds.
const accessAreasLimiter = createRateLimiter({ windowMs: 60_000, max: 60 })

export const mapMeasureAccessAreasRouter = router({
	accessAreas: protectedProcedure
		.use(rateLimitByUser(accessAreasLimiter))
		.input(mapMeasureAccessAreasInputSchema)
		.output(mapMeasureAccessAreasResultSchema)
		.mutation(async ({ ctx, input }) => {
			await requireMeasureAccess(ctx.session, input.operationId)
			return measureAccessAreas(input)
		}),
})
