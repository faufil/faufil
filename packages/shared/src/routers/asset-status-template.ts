import { assetStatusTemplates, db, eq } from '@faufil/db'
import {
	assetStatusCodeSchema,
	assetStatusTemplateSchema,
	updateAssetStatusTemplateInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { protectedProcedure, router } from '../trpc'

// Organization editor for the 5-status Asset Status template.
// Mirrors asset-type-template.ts but **constrained**: the axis is a fixed 5-code
// backbone, so there is deliberately no `create` and no `delete`, and
// `update` touches label + colour only (`code`/`isReserved` immutable). Same
// Organization-write gate as the other catalogs.

// Lifecycle order (available → en_route → active → unavailable → out_of_service),
// so the editor lists the 5 rows in the order a Moyen moves through them rather
// than by insertion/id.
const LIFECYCLE_INDEX = new Map(assetStatusCodeSchema.options.map((code, i) => [code, i]))

export const assetStatusTemplateRouter = router({
	// Gated on any Organization role, matching map-layer-template.ts's
	// existing precedent for this same "Organization-scoped catalog read" shape.
	list: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(assetStatusTemplateSchema))
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN', 'EDITOR', 'MEMBER'])
			const rows = await db
				.select()
				.from(assetStatusTemplates)
				.where(eq(assetStatusTemplates.organizationId, input.organizationId))
			return rows.sort(
				(a, b) => (LIFECYCLE_INDEX.get(a.code) ?? 0) - (LIFECYCLE_INDEX.get(b.code) ?? 0),
			)
		}),

	// Relabel/recolour only. `label` null = reset to the translatable default.
	update: protectedProcedure
		.input(updateAssetStatusTemplateInputSchema)
		.output(assetStatusTemplateSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(assetStatusTemplates)
				.where(eq(assetStatusTemplates.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['EDITOR', 'ADMIN'])

			await db
				.update(assetStatusTemplates)
				.set({ label: input.label, color: input.color })
				.where(eq(assetStatusTemplates.id, input.id))

			const [row] = await db
				.select()
				.from(assetStatusTemplates)
				.where(eq(assetStatusTemplates.id, input.id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),
})
