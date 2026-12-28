// The Politiques d'Organisation procedures that live outside organization.ts
// (at its size limit), merged into the `organization` router as one. Before a shorter
// retention window is saved, the App Coordination says how many closed Operations the next
// sweep would anonymize.
import { retentionPreviewInputSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { countOperationsPastRetention } from '../history-retention-candidates'
import { findLiveOrganization } from '../live-organization'
import { mergeRouters, protectedProcedure, router } from '../trpc'
import { organizationPositionEstimateRouter } from './position-estimate-policy'

const retentionPreviewRouter = router({
	// Admin only, like `updateRetentionPolicy`: only the person who can shorten the window
	// needs the count. The sweep's own rule, through `countOperationsPastRetention`.
	retentionPreview: protectedProcedure
		.input(retentionPreviewInputSchema)
		.output(z.object({ operationCount: z.number().int().min(0) }))
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.id, ['ADMIN'])
			if (!(await findLiveOrganization(input.id))) throw new TRPCError({ code: 'NOT_FOUND' })
			return {
				operationCount: await countOperationsPastRetention(input.id, input.retentionWindowDays),
			}
		}),
})

export const organizationPolicyRouter = mergeRouters(
	organizationPositionEstimateRouter,
	retentionPreviewRouter,
)
