// « Mesurer » in the App Coordination. Mutations rather than queries, like
// `distribution.propose`: they call ORS, and a selection of 100 Moyens is too long for a URL.
// Nothing is written.
import {
	mapMeasureRouteInputSchema,
	mapMeasureRouteResultSchema,
	mapMeasureTravelTimesInputSchema,
	mapMeasureTravelTimesResultSchema,
} from '@faufil/domain'

import { measureRoute, measureTravelTimes } from '../map-measure'
import { createRateLimiter, rateLimitByUser } from '../rate-limit'
import { mergeRouters, protectedProcedure, router } from '../trpc'
import { requireMeasureAccess } from './map-measure-access'
import { mapMeasureAccessAreasRouter } from './map-measure-access-areas'

// Per person. The app recomputes travel times every 30 s at most; the rest of the
// budget covers picking another target or another selection.
const routeLimiter = createRateLimiter({ windowMs: 60_000, max: 30 })
const travelTimesLimiter = createRateLimiter({ windowMs: 60_000, max: 20 })

const routeAndTravelTimesRouter = router({
	route: protectedProcedure
		.use(rateLimitByUser(routeLimiter))
		.input(mapMeasureRouteInputSchema)
		.output(mapMeasureRouteResultSchema)
		.mutation(async ({ ctx, input }) => {
			await requireMeasureAccess(ctx.session, input.operationId)
			return measureRoute(input)
		}),

	travelTimes: protectedProcedure
		.use(rateLimitByUser(travelTimesLimiter))
		.input(mapMeasureTravelTimesInputSchema)
		.output(mapMeasureTravelTimesResultSchema)
		.mutation(async ({ ctx, input }) => {
			await requireMeasureAccess(ctx.session, input.operationId)
			return measureTravelTimes(input, ctx.session.user.id)
		}),
})

export const mapMeasureRouter = mergeRouters(routeAndTravelTimesRouter, mapMeasureAccessAreasRouter)
