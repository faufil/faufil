import { asc, db, eq, mapLayerTemplates } from '@faufil/db'
import {
	createMapLayerTemplateInputSchema,
	generateId,
	mapLayerTemplateSchema,
	nextPosition,
	normalizeMapLayerLegendUrl,
	renumber,
	reorderMapLayerTemplatesInputSchema,
	updateMapLayerTemplateInputSchema,
	validateReorder,
	withNormalizedLegendUrl,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { insertReturning, updateReturning } from '../db-helpers'
import { protectedProcedure, router } from '../trpc'

// The Organization-level catalog
// (Paramètres d'Organisation › Calques), same template/copy shape as
// poiTypeTemplateRouter, but Admin-only (not the EDITOR-inclusive gate the
// Type templates use): a calque's URL template is server-trusted input the
// browser fetches directly, a different trust surface than a Type's
// name/icon/color.
function orderedTemplatesByOrganization(organizationId: string) {
	return db
		.select()
		.from(mapLayerTemplates)
		.where(eq(mapLayerTemplates.organizationId, organizationId))
		.orderBy(
			asc(mapLayerTemplates.position),
			asc(mapLayerTemplates.createdAt),
			asc(mapLayerTemplates.id),
		)
}

export const mapLayerTemplateRouter = router({
	list: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(mapLayerTemplateSchema))
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN', 'EDITOR', 'MEMBER'])
			return orderedTemplatesByOrganization(input.organizationId)
		}),

	create: protectedProcedure
		.input(createMapLayerTemplateInputSchema)
		.output(mapLayerTemplateSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN'])

			// A new entry lands at the end of the catalog.
			const existing = await db
				.select({ position: mapLayerTemplates.position })
				.from(mapLayerTemplates)
				.where(eq(mapLayerTemplates.organizationId, input.organizationId))

			const id = generateId()
			return insertReturning(
				db
					.insert(mapLayerTemplates)
					.values({
						id,
						organizationId: input.organizationId,
						name: input.name,
						sourceLabel: input.sourceLabel,
						urlTemplate: input.urlTemplate,
						attribution: input.attribution,
						legendUrl: normalizeMapLayerLegendUrl(input.legendUrl),
						defaultOpacity: input.defaultOpacity,
						position: nextPosition(existing.map((row) => row.position)),
					})
					.returning(),
			)
		}),

	update: protectedProcedure
		.input(updateMapLayerTemplateInputSchema)
		.output(mapLayerTemplateSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(mapLayerTemplates)
				.where(eq(mapLayerTemplates.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['ADMIN'])

			const { id, ...changes } = withNormalizedLegendUrl(input)
			return updateReturning(
				db.update(mapLayerTemplates).set(changes).where(eq(mapLayerTemplates.id, id)).returning(),
			)
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(mapLayerTemplates)
				.where(eq(mapLayerTemplates.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['ADMIN'])

			// Deleting a Template touches no Operation already
			// created; those keep their own independent copy.
			await db.delete(mapLayerTemplates).where(eq(mapLayerTemplates.id, input.id))
		}),

	// The complete ordered list of ids for one Organization, renumbered 0..n-1 in
	// a transaction, rejected if it isn't exactly this Organization's own set —
	// identical contract to the Type templates' reorder.
	reorder: protectedProcedure
		.input(reorderMapLayerTemplatesInputSchema)
		.output(z.array(mapLayerTemplateSchema))
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN'])

			const scope = await db
				.select({ id: mapLayerTemplates.id })
				.from(mapLayerTemplates)
				.where(eq(mapLayerTemplates.organizationId, input.organizationId))

			const failure = validateReorder(
				input.orderedIds,
				scope.map((row) => row.id),
			)
			if (failure) {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: `Reorder rejected (${failure.reason}): ${failure.ids.join(', ')}`,
				})
			}

			await db.transaction(async (tx) => {
				for (const { id, position } of renumber(input.orderedIds)) {
					await tx
						.update(mapLayerTemplates)
						.set({ position })
						.where(eq(mapLayerTemplates.id, id))
				}
			})

			return orderedTemplatesByOrganization(input.organizationId)
		}),
})
