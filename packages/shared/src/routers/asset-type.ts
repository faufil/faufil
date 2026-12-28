import { asc, assetTypes, db, eq } from '@faufil/db'
import {
	assetTypeSchema,
	createAssetTypeInputSchema,
	generateId,
	nextPosition,
	renumber,
	reorderAssetTypesInputSchema,
	updateAssetTypeInputSchema,
	validateReorder,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership, requireOperationRole } from '../authorization'
import { insertReturning, updateReturning } from '../db-helpers'
import { journalCreated, journalDeleted, journalUpdated } from '../operation-object-journal'
import { protectedProcedure, router } from '../trpc'
import { deleteTypeUnlessUsed } from '../type-in-use'

// Operation-scoped copy of an Organization's assetTypeTemplates (seeded at
// operation.create, see operation.ts), independently editable from then on. Not
// tied to one participating Organization's Assets — same reasoning as POI's
// Admin/Éditeur door (poi.ts's resolvePoiCreateDoor/requirePoiWriteScope): the
// plain Operation Role gate applies, not requireOperationEditScope's
// Organization-scoped one.
type Session = Parameters<typeof requireOperationRole>[0]
const requireAssetTypeEditScope = (session: Session, operationId: string) =>
	requireOperationRole(session, operationId, ['ADMIN', 'EDITOR'])

export const assetTypeRouter = router({
	create: protectedProcedure
		.input(createAssetTypeInputSchema)
		.output(assetTypeSchema)
		.mutation(async ({ ctx, input }) => {
			await requireAssetTypeEditScope(ctx.session, input.operationId)

			// A new entry lands at the end of the catalog.
			const existing = await db
				.select({ position: assetTypes.position })
				.from(assetTypes)
				.where(eq(assetTypes.operationId, input.operationId))

			const row = await insertReturning(
				db
					.insert(assetTypes)
					.values({
						id: generateId(),
						operationId: input.operationId,
						name: input.name,
						profile: input.profile,
						icon: input.icon,
						position: nextPosition(existing.map((row) => row.position)),
					})
					.returning(),
			)
			return journalCreated(ctx.session.user.id, 'assetType', row)
		}),

	// Sorted server-side with a stable tie-break.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(assetTypeSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			return db
				.select()
				.from(assetTypes)
				.where(eq(assetTypes.operationId, input.operationId))
				.orderBy(asc(assetTypes.position), asc(assetTypes.createdAt), asc(assetTypes.id))
		}),

	// See asset-type-template.ts's `reorder`; the
	// Operation's copy reorders on the same contract, independently of its source.
	reorder: protectedProcedure
		.input(reorderAssetTypesInputSchema)
		.output(z.array(assetTypeSchema))
		.mutation(async ({ ctx, input }) => {
			await requireAssetTypeEditScope(ctx.session, input.operationId)

			const scope = await db
				.select({ id: assetTypes.id })
				.from(assetTypes)
				.where(eq(assetTypes.operationId, input.operationId))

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
					await tx.update(assetTypes).set({ position }).where(eq(assetTypes.id, id))
				}
			})

			return db
				.select()
				.from(assetTypes)
				.where(eq(assetTypes.operationId, input.operationId))
				.orderBy(asc(assetTypes.position), asc(assetTypes.createdAt), asc(assetTypes.id))
		}),

	update: protectedProcedure
		.input(updateAssetTypeInputSchema)
		.output(assetTypeSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(assetTypes).where(eq(assetTypes.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireAssetTypeEditScope(ctx.session, existing.operationId)

			const { id, ...changes } = input
			const row = await updateReturning(
				db.update(assetTypes).set(changes).where(eq(assetTypes.id, id)).returning(),
			)
			return journalUpdated(ctx.session.user.id, 'assetType', existing, row, changes)
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(assetTypes).where(eq(assetTypes.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireAssetTypeEditScope(ctx.session, existing.operationId)
			await deleteTypeUnlessUsed('asset', input.id)
			journalDeleted(ctx.session.user.id, 'assetType', existing)
		}),
})
