// Is the Operation's declared Périmètre inside the routing engine's
// actually-loaded extent? Read-only, same role gate as geocode.search (any member,
// including Observateur/Acteur, can ask before requesting a route — this never mutates,
// only tells the App PC what to expect). Degrades to `unavailable` rather than an error
// when no extent is configured or the Operation has no Périmètre yet, same idiom as
// `poiAssignment`'s own route computation and `geocode.search`.
import { db, eq, operations } from '@faufil/db'
import { routingCoverageResultSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { getOperationRole } from '../authorization'
import { createObserverThrottle } from '../observer-rate-limit'
import { checkRoutingCoverage, orsCoverageExtent } from '../routing'
import { protectedProcedure, router } from '../trpc'
import { derivePerimeter } from './operation-stats'

// See observer-rate-limit.ts for the full reasoning. 30/min
// comfortably covers a visitor's map interactions (each pan/zoom triggers at
// most a handful of coverage checks) while bounding a scripted loop. Keyed by
// the caller's own user id — an OBSERVER's public-link session is one account
// per link, so this is effectively per-link already.
const throttleObserver = createObserverThrottle(60_000, 30)

export const routingRouter = router({
	coverage: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(routingCoverageResultSchema)
		.query(async ({ ctx, input }) => {
			const role = await getOperationRole(ctx.session, input.operationId)
			if (!role || !['ADMIN', 'EDITOR', 'MEMBER', 'OBSERVER', 'ACTEUR'].includes(role)) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}
			throttleObserver(role, ctx.session.user.id)
			const [row] = await db
				.select({
					perimeterWest: operations.perimeterWest,
					perimeterSouth: operations.perimeterSouth,
					perimeterEast: operations.perimeterEast,
					perimeterNorth: operations.perimeterNorth,
				})
				.from(operations)
				.where(eq(operations.id, input.operationId))
			const perimeter = row ? derivePerimeter(row) : null
			return checkRoutingCoverage(perimeter, orsCoverageExtent)
		}),
})
