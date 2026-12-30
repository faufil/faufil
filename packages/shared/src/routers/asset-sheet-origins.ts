import { and, assetPositions, assets, db, desc, eq, logEntries } from '@faufil/db'
import { dataOriginSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { loadOrigins, originIn } from '../record-origin-read'
import { protectedProcedure, router } from '../trpc'
import { entryTime } from './log-entry'

// How the Moyen's present position and status reached the server, for its sheet: internet,
// SMS or beacon, with the relays and whose phone deposited them. Any member reads it.
export const assetSheetOriginsRouter = router({
	origins: protectedProcedure
		.input(z.object({ operationId: z.string().uuid(), assetId: z.string().uuid() }))
		.output(
			z.object({
				/** Null without a position. */
				position: dataOriginSchema.nullable(),
				/** Null when the status never changed since the Moyen was created. */
				status: dataOriginSchema.nullable(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const [asset] = await db
				.select({
					positionAssetId: assetPositions.assetId,
					positionRecordId: assetPositions.relayedRecordId,
				})
				.from(assets)
				.leftJoin(assetPositions, eq(assetPositions.assetId, assets.id))
				.where(and(eq(assets.id, input.assetId), eq(assets.operationId, input.operationId)))
			if (!asset) throw new TRPCError({ code: 'NOT_FOUND', message: 'Asset not in this Operation' })
			const [status] = await db
				.select({ relayedRecordId: logEntries.relayedRecordId })
				.from(logEntries)
				.where(
					and(
						eq(logEntries.targetType, 'asset'),
						eq(logEntries.targetId, input.assetId),
						eq(logEntries.code, 'ASSET_STATUS_CHANGED'),
					),
				)
				.orderBy(desc(entryTime), desc(logEntries.createdAt))
				.limit(1)
			const origins = await loadOrigins([asset.positionRecordId, status?.relayedRecordId])
			return {
				position: asset.positionAssetId ? originIn(origins, asset.positionRecordId) : null,
				status: status ? originIn(origins, status.relayedRecordId) : null,
			}
		}),
})
