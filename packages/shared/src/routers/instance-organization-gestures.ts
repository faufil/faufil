// The only writes an Instance Manager makes on an Organization: change its
// Palier, and block or unblock it at the `TRIAL` Palier. Each one is
// written to the Registre d'instance.
import {
	organizationBlockInputSchema,
	organizationBlockWarningsSchema,
	organizationTierSchema,
} from '@faufil/domain'
import { z } from 'zod'

import { requireInstanceManager } from '../authorization'
import { setInstanceOrganizationTier } from '../instance-organization-tier'
import {
	blockTrialOrganization,
	organizationBlockWarnings,
	unblockOrganization,
} from '../organization-block'
import { protectedProcedure } from '../trpc'

export const instanceOrganizationGestures = {
	setOrganizationTier: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid(), tier: organizationTierSchema }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			await setInstanceOrganizationTier({
				...input,
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
			})
		}),

	// Read by the confirmation window, before the block closes the open Operations.
	getOrganizationBlockWarnings: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(organizationBlockWarningsSchema)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			return organizationBlockWarnings(input.organizationId)
		}),

	blockOrganization: protectedProcedure
		.input(organizationBlockInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			await blockTrialOrganization({
				...input,
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
			})
		}),

	unblockOrganization: protectedProcedure
		.input(organizationBlockInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			await unblockOrganization({
				...input,
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
			})
		}),
}
