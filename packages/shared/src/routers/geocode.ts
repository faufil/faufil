// `geocode.search`: a geographic search for the unified map search bars.
// Op-scoped like the other map queries (any member, including Observateur, can search); the
// engine is the env-resolved `geocodingProvider` (Photon), and an `unavailable` outcome
// returns an empty list rather than an error — a missing/misconfigured geocoder degrades to
// "no results", never a crash.
import { geocodeResultItemSchema, geocodeSearchInputSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { getOperationRole } from '../authorization'
import { geocodingProvider } from '../geocoding'
import { createObserverThrottle } from '../observer-rate-limit'
import { protectedProcedure, router } from '../trpc'

// See observer-rate-limit.ts for the full reasoning. Same
// window/cap as routing.coverage — a visitor's search bar usage is comparably
// bursty.
const throttleObserver = createObserverThrottle(60_000, 30)

export const geocodeRouter = router({
	search: protectedProcedure
		.input(geocodeSearchInputSchema)
		.output(z.array(geocodeResultItemSchema))
		.query(async ({ ctx, input }) => {
			// ACTEUR: Membre parity on geocoding search.
			const role = await getOperationRole(ctx.session, input.operationId)
			if (!role || !['ADMIN', 'EDITOR', 'MEMBER', 'OBSERVER', 'ACTEUR'].includes(role)) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}
			throttleObserver(role, ctx.session.user.id)
			const result = await geocodingProvider.search({ query: input.query, focus: input.focus })
			return result.status === 'ok' ? result.results : []
		}),
})
