// `organization.consumption`, the Consommation page: what the Organisation stores,
// numbers only. Admin-only.
import { z } from 'zod'

import { requireInstanceManager, requireOrgRole } from '../authorization'
import { organizationConsumption } from '../organization-consumption'
import { protectedProcedure } from '../trpc'

export const organizationConsumptionProcedure = protectedProcedure
	.input(z.object({ id: z.string().uuid() }))
	.query(async ({ ctx, input }) => {
		await requireOrgRole(ctx.session, input.id, ['ADMIN'])
		return organizationConsumption(input.id)
	})

// The same block on the instance's fiche of an Organisation. Numbers only, so
// not written to the Instance register, like the rest of the fiche.
export const instanceOrganizationConsumptionProcedure = protectedProcedure
	.input(z.object({ organizationId: z.string().uuid() }))
	.query(async ({ ctx, input }) => {
		await requireInstanceManager(ctx.session)
		return organizationConsumption(input.organizationId)
	})
