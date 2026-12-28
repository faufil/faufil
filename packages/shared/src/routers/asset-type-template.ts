import { asc, assetTypeTemplates, db, eq } from '@faufil/db'
import {
	assetTypeTemplateSchema,
	createAssetTypeTemplateInputSchema,
	generateId,
	nextPosition,
	renumber,
	reorderAssetTypeTemplatesInputSchema,
	updateAssetTypeTemplateInputSchema,
	validateReorder,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { insertReturning } from '../db-helpers'
import { protectedProcedure, router } from '../trpc'

// Organization-level catalog of Asset Type templates — same gate
// as other Organization-scoped writes (organization.update, team.create).
export const assetTypeTemplateRouter = router({
	create: protectedProcedure
		.input(createAssetTypeTemplateInputSchema)
		.output(assetTypeTemplateSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['EDITOR', 'ADMIN'])

			// A new entry lands at the end of the catalog.
			const existing = await db
				.select({ position: assetTypeTemplates.position })
				.from(assetTypeTemplates)
				.where(eq(assetTypeTemplates.organizationId, input.organizationId))

			const id = generateId()
			return insertReturning(
				db
					.insert(assetTypeTemplates)
					.values({
						position: nextPosition(existing.map((row) => row.position)),
						id,
						organizationId: input.organizationId,
						name: input.name,
						profile: input.profile,
						icon: input.icon,
					})
					.returning(),
			)
		}),

	// Sorted server-side with a stable tie-break, exactly
	// as poi-type-template.ts does; a client that knows nothing about ordering still
	// renders the catalog in the right order.
	// Gated on any Organization role, matching map-layer-template.ts's
	// existing precedent for this same "Organization-scoped catalog read" shape.
	list: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(assetTypeTemplateSchema))
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN', 'EDITOR', 'MEMBER'])
			return db
				.select()
				.from(assetTypeTemplates)
				.where(eq(assetTypeTemplates.organizationId, input.organizationId))
				.orderBy(
					asc(assetTypeTemplates.position),
					asc(assetTypeTemplates.createdAt),
					asc(assetTypeTemplates.id),
				)
		}),

	// One write carrying the whole ordered list, renumbered
	// 0..n-1 in a transaction, rejected if it isn't exactly this Organization's own
	// set. Identical contract to poi-type-template.ts's `reorder`.
	reorder: protectedProcedure
		.input(reorderAssetTypeTemplatesInputSchema)
		.output(z.array(assetTypeTemplateSchema))
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['EDITOR', 'ADMIN'])

			const scope = await db
				.select({ id: assetTypeTemplates.id })
				.from(assetTypeTemplates)
				.where(eq(assetTypeTemplates.organizationId, input.organizationId))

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
					await tx.update(assetTypeTemplates).set({ position }).where(eq(assetTypeTemplates.id, id))
				}
			})

			return db
				.select()
				.from(assetTypeTemplates)
				.where(eq(assetTypeTemplates.organizationId, input.organizationId))
				.orderBy(
					asc(assetTypeTemplates.position),
					asc(assetTypeTemplates.createdAt),
					asc(assetTypeTemplates.id),
				)
		}),

	update: protectedProcedure
		.input(updateAssetTypeTemplateInputSchema)
		.output(assetTypeTemplateSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(assetTypeTemplates)
				.where(eq(assetTypeTemplates.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['EDITOR', 'ADMIN'])

			const { id, ...changes } = input
			await db.update(assetTypeTemplates).set(changes).where(eq(assetTypeTemplates.id, id))

			const [row] = await db.select().from(assetTypeTemplates).where(eq(assetTypeTemplates.id, id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(assetTypeTemplates)
				.where(eq(assetTypeTemplates.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOrgRole(ctx.session, existing.organizationId, ['EDITOR', 'ADMIN'])

			await db.delete(assetTypeTemplates).where(eq(assetTypeTemplates.id, input.id))
		}),
})
