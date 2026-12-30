import { and, assets, db, eq } from '@faufil/db'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { resolveAssetPauseIntervals } from '../position-report'
import { mergeRouters, protectedProcedure, router } from '../trpc'
import { assetSheetTripsRouter } from './asset-sheet'
import { assetSheetHistoryRouter } from './asset-sheet-history'
import { assetSheetOriginsRouter } from './asset-sheet-origins'

// What « Maintenant » of a Moyen's sheet reads beside Pilotage's own queries: any member.

const assetSheetNowRouter = router({
	// When the Moyen's ongoing Pause began: the first entry of its last run of
	// `ASSET_STATUS_CHANGED` to `unavailable` in the Journal. Null when
	// it is not paused, or paused with no entry (a Moyen created Indisponible).
	pausedSince: protectedProcedure
		.input(z.object({ operationId: z.string().uuid(), assetId: z.string().uuid() }))
		.output(z.object({ since: z.date().nullable() }))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const [asset] = await db
				.select({ id: assets.id })
				.from(assets)
				.where(and(eq(assets.id, input.assetId), eq(assets.operationId, input.operationId)))
			if (!asset) throw new TRPCError({ code: 'NOT_FOUND', message: 'Asset not in this Operation' })
			const last = (await resolveAssetPauseIntervals(input.assetId)).at(-1)
			return { since: last && last.end === null ? last.start : null }
		}),
})

// The whole `assetSheet` router: its Trajets, its past and its present.
export const assetSheetRouter = mergeRouters(
	assetSheetTripsRouter,
	assetSheetHistoryRouter,
	assetSheetNowRouter,
	assetSheetOriginsRouter,
)
