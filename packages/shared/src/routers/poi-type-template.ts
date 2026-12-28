import { asc, db, eq, poiTypeTemplates } from '@faufil/db'
import {
	createPoiTypeTemplateInputSchema,
	generateId,
	nextPosition,
	poiTypeTemplateSchema,
	renumber,
	reorderPoiTypeTemplatesInputSchema,
	updatePoiTypeTemplateInputSchema,
	validateReorder,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { insertReturning } from '../db-helpers'
import { protectedProcedure, router } from '../trpc'

// Organization-level catalog, same template/copy relationship and gate as
// assetTypeTemplateRouter — see asset-type-template.ts.
export const poiTypeTemplateRouter = router({
	create: protectedProcedure
		.input(createPoiTypeTemplateInputSchema)
		.output(poiTypeTemplateSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['EDITOR', 'ADMIN'])

			// A new entry lands at the end of the catalog.
			const existing = await db
				.select({ position: poiTypeTemplates.position })
				.from(poiTypeTemplates)
				.where(eq(poiTypeTemplates.organizationId, input.organizationId))

			const id = generateId()
			return insertReturning(
				db
					.insert(poiTypeTemplates)
					.values({
						id,
						organizationId: input.organizationId,
						name: input.name,
						icon: input.icon,
						color: input.color,
						dangerous: input.dangerous ?? false,
						position: nextPosition(existing.map((row) => row.position)),
					})
					.returning(),
			)
		}),

	// Sorted server-side, with `createdAt` then `id` as a
	// stable tie-break so two rows sharing a position (theoretically possible only
	// mid-migration) never swap between calls. A client that knows nothing about
	// ordering still renders the catalog in the right order.
	// Gated on any Organization role, matching map-layer-template.ts's
	// existing precedent for this same "Organization-scoped catalog read" shape.
	list: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(poiTypeTemplateSchema))
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN', 'EDITOR', 'MEMBER'])
			return db
				.select()
				.from(poiTypeTemplates)
				.where(eq(poiTypeTemplates.organizationId, input.organizationId))
				.orderBy(
					asc(poiTypeTemplates.position),
					asc(poiTypeTemplates.createdAt),
					asc(poiTypeTemplates.id),
				)
		}),

	// One write carrying the whole ordered list, renumbered
	// 0..n-1 inside a transaction. Rejected outright if the list isn't exactly this
	// Organization's own set: a stale or foreign list would silently drop or invent
	// order rather than fail.
	reorder: protectedProcedure
		.input(reorderPoiTypeTemplatesInputSchema)
		.output(z.array(poiTypeTemplateSchema))
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['EDITOR', 'ADMIN'])

			const scope = await db
				.select({ id: poiTypeTemplates.id })
				.from(poiTypeTemplates)
				.where(eq(poiTypeTemplates.organizationId, input.organizationId))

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
					await tx.update(poiTypeTemplates).set({ position }).where(eq(poiTypeTemplates.id, id))
				}
			})

			return db
				.select()
				.from(poiTypeTemplates)
				.where(eq(poiTypeTemplates.organizationId, input.organizationId))
				.orderBy(
					asc(poiTypeTemplates.position),
					asc(poiTypeTemplates.createdAt),
					asc(poiTypeTemplates.id),
				)
		}),

	update: protectedProcedure
		.input(updatePoiTypeTemplateInputSchema)
		.output(poiTypeTemplateSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(poiTypeTemplates)
				.where(eq(poiTypeTemplates.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['EDITOR', 'ADMIN'])

			const { id, ...changes } = input
			await db.update(poiTypeTemplates).set(changes).where(eq(poiTypeTemplates.id, id))

			const [row] = await db.select().from(poiTypeTemplates).where(eq(poiTypeTemplates.id, id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(poiTypeTemplates)
				.where(eq(poiTypeTemplates.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['EDITOR', 'ADMIN'])

			await db.delete(poiTypeTemplates).where(eq(poiTypeTemplates.id, input.id))
		}),
})
