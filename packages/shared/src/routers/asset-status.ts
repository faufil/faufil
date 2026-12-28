// Read-only — the 5 default statuses are seeded automatically by
// operation.create; editing the list is a separate, later concern.

import { assetStatusDefinitions, db, eq } from '@faufil/db'
import { assetStatusDefinitionSchema } from '@faufil/domain'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { protectedProcedure, router } from '../trpc'

export const assetStatusRouter = router({
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(assetStatusDefinitionSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			return db
				.select()
				.from(assetStatusDefinitions)
				.where(eq(assetStatusDefinitions.operationId, input.operationId))
		}),
})
