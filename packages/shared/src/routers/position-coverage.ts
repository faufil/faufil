// Which Moyens already send their position since the Operation opened: what the App
// Coordination's « Opération ouverte » banner counts. Lives beside `position.ts` (merged
// into the same `position` router) because that file is at its size limit.
import { and, assets, db, eq, gte, isNull, operations, positions, trackers } from '@faufil/db'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { protectedProcedure, router } from '../trpc'

const coverageSchema = z.object({
	// Moyens with a live beacon. The crew is read from the active Assignments the screen
	// already holds, so a Moyen with neither never counts: it will never send anything.
	beaconAssetIds: z.array(z.string()),
	// Moyens with a reading from a phone or a beacon since `activatedAt`. A manual
	// placement never writes a reading, so it does not count.
	sendingAssetIds: z.array(z.string()),
})

export const positionCoverageRouter = router({
	coverage: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(coverageSchema)
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const [operation] = await db
				.select({ activatedAt: operations.activatedAt })
				.from(operations)
				.where(eq(operations.id, input.operationId))
			const beacons = await db
				.selectDistinct({ assetId: trackers.assetId })
				.from(trackers)
				.innerJoin(assets, eq(assets.id, trackers.assetId))
				.where(
					and(
						eq(trackers.operationId, input.operationId),
						isNull(trackers.endedAt),
						isNull(assets.archivedAt),
					),
				)
			const activatedAt = operation?.activatedAt
			const sending = activatedAt
				? await db
						.selectDistinct({ assetId: positions.assetId })
						.from(positions)
						.where(
							and(
								eq(positions.operationId, input.operationId),
								gte(positions.capturedAt, activatedAt),
							),
						)
				: []
			return {
				beaconAssetIds: beacons.flatMap((row) => (row.assetId ? [row.assetId] : [])),
				sendingAssetIds: sending.map((row) => row.assetId),
			}
		}),
})
