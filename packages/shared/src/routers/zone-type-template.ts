import { asc, db, eq, zoneTypeTemplates } from '@faufil/db'
import {
	createZoneTypeTemplateInputSchema,
	generateId,
	nextPosition,
	renumber,
	reorderZoneTypeTemplatesInputSchema,
	updateZoneTypeTemplateInputSchema,
	validateReorder,
	zoneTypeTemplateSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { insertReturning } from '../db-helpers'
import { protectedProcedure, router } from '../trpc'

// Organization-level catalog, same template/copy relationship and gate as
// assetTypeTemplateRouter/poiTypeTemplateRouter — see poi-type-template.ts.
export const zoneTypeTemplateRouter = router({
	create: protectedProcedure
		.input(createZoneTypeTemplateInputSchema)
		.output(zoneTypeTemplateSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['EDITOR', 'ADMIN'])

			// A new entry lands at the end of the catalog.
			const existing = await db
				.select({ position: zoneTypeTemplates.position })
				.from(zoneTypeTemplates)
				.where(eq(zoneTypeTemplates.organizationId, input.organizationId))

			const id = generateId()
			return insertReturning(
				db
					.insert(zoneTypeTemplates)
					.values({
						position: nextPosition(existing.map((row) => row.position)),
						id,
						organizationId: input.organizationId,
						name: input.name,
						strokeColor: input.strokeColor,
						strokeStyle: input.strokeStyle,
						strokeWidth: input.strokeWidth,
						fillColor: input.fillColor ?? null,
						defaultKind: input.defaultKind ?? 'information',
					})
					.returning(),
			)
		}),

	// Sorted server-side with a stable tie-break, as the
	// POI and Moyen catalogs already are.
	// Gated on any Organization role, matching map-layer-template.ts's
	// existing precedent for this same "Organization-scoped catalog read" shape.
	list: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(zoneTypeTemplateSchema))
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN', 'EDITOR', 'MEMBER'])
			return db
				.select()
				.from(zoneTypeTemplates)
				.where(eq(zoneTypeTemplates.organizationId, input.organizationId))
				.orderBy(
					asc(zoneTypeTemplates.position),
					asc(zoneTypeTemplates.createdAt),
					asc(zoneTypeTemplates.id),
				)
		}),

	// One write carrying the whole ordered list, renumbered
	// 0..n-1 in a transaction, rejected if it isn't exactly this Organization's set.
	reorder: protectedProcedure
		.input(reorderZoneTypeTemplatesInputSchema)
		.output(z.array(zoneTypeTemplateSchema))
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['EDITOR', 'ADMIN'])

			const scope = await db
				.select({ id: zoneTypeTemplates.id })
				.from(zoneTypeTemplates)
				.where(eq(zoneTypeTemplates.organizationId, input.organizationId))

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
					await tx.update(zoneTypeTemplates).set({ position }).where(eq(zoneTypeTemplates.id, id))
				}
			})

			return db
				.select()
				.from(zoneTypeTemplates)
				.where(eq(zoneTypeTemplates.organizationId, input.organizationId))
				.orderBy(
					asc(zoneTypeTemplates.position),
					asc(zoneTypeTemplates.createdAt),
					asc(zoneTypeTemplates.id),
				)
		}),

	update: protectedProcedure
		.input(updateZoneTypeTemplateInputSchema)
		.output(zoneTypeTemplateSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(zoneTypeTemplates)
				.where(eq(zoneTypeTemplates.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['EDITOR', 'ADMIN'])

			const { id, ...changes } = input
			await db.update(zoneTypeTemplates).set(changes).where(eq(zoneTypeTemplates.id, id))

			const [row] = await db.select().from(zoneTypeTemplates).where(eq(zoneTypeTemplates.id, id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(zoneTypeTemplates)
				.where(eq(zoneTypeTemplates.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['EDITOR', 'ADMIN'])

			await db.delete(zoneTypeTemplates).where(eq(zoneTypeTemplates.id, input.id))
		}),
})
