import { asc, db, eq, poiTypes } from '@faufil/db'
import {
	createPoiTypeInputSchema,
	generateId,
	nextPosition,
	poiTypeSchema,
	renumber,
	reorderPoiTypesInputSchema,
	updatePoiTypeInputSchema,
	validateReorder,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership, requireOperationRole } from '../authorization'
import { insertReturning, updateReturning } from '../db-helpers'
import { journalCreated, journalDeleted, journalUpdated } from '../operation-object-journal'
import { protectedProcedure, router } from '../trpc'
import { deleteTypeUnlessUsed } from '../type-in-use'

// Operation-scoped copy of an Organization's poiTypeTemplates — same gate
// reasoning as assetTypeRouter (poi.ts's Admin/Éditeur door precedent —
// resolvePoiCreateDoor/requirePoiWriteScope).
type Session = Parameters<typeof requireOperationRole>[0]
const requirePoiTypeEditScope = (session: Session, operationId: string) =>
	requireOperationRole(session, operationId, ['ADMIN', 'EDITOR'])

export const poiTypeRouter = router({
	create: protectedProcedure
		.input(createPoiTypeInputSchema)
		.output(poiTypeSchema)
		.mutation(async ({ ctx, input }) => {
			await requirePoiTypeEditScope(ctx.session, input.operationId)

			// A new entry lands at the end of the catalog.
			const existing = await db
				.select({ position: poiTypes.position })
				.from(poiTypes)
				.where(eq(poiTypes.operationId, input.operationId))

			const row = await insertReturning(
				db
					.insert(poiTypes)
					.values({
						id: generateId(),
						operationId: input.operationId,
						name: input.name,
						icon: input.icon,
						color: input.color,
						dangerous: input.dangerous ?? false,
						position: nextPosition(existing.map((row) => row.position)),
					})
					.returning(),
			)
			return journalCreated(ctx.session.user.id, 'poiType', row)
		}),

	// Sorted server-side with a stable tie-break, so both
	// apps get the catalog order without any client-side sorting.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(poiTypeSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			return db
				.select()
				.from(poiTypes)
				.where(eq(poiTypes.operationId, input.operationId))
				.orderBy(asc(poiTypes.position), asc(poiTypes.createdAt), asc(poiTypes.id))
		}),

	// See poi-type-template.ts's `reorder`; the Operation's
	// copy reorders on exactly the same contract, independently of its source catalog.
	reorder: protectedProcedure
		.input(reorderPoiTypesInputSchema)
		.output(z.array(poiTypeSchema))
		.mutation(async ({ ctx, input }) => {
			await requirePoiTypeEditScope(ctx.session, input.operationId)

			const scope = await db
				.select({ id: poiTypes.id })
				.from(poiTypes)
				.where(eq(poiTypes.operationId, input.operationId))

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
					await tx.update(poiTypes).set({ position }).where(eq(poiTypes.id, id))
				}
			})

			return db
				.select()
				.from(poiTypes)
				.where(eq(poiTypes.operationId, input.operationId))
				.orderBy(asc(poiTypes.position), asc(poiTypes.createdAt), asc(poiTypes.id))
		}),

	update: protectedProcedure
		.input(updatePoiTypeInputSchema)
		.output(poiTypeSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(poiTypes).where(eq(poiTypes.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requirePoiTypeEditScope(ctx.session, existing.operationId)

			const { id, ...changes } = input
			const row = await updateReturning(
				db.update(poiTypes).set(changes).where(eq(poiTypes.id, id)).returning(),
			)
			return journalUpdated(ctx.session.user.id, 'poiType', existing, row, changes)
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(poiTypes).where(eq(poiTypes.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requirePoiTypeEditScope(ctx.session, existing.operationId)
			await deleteTypeUnlessUsed('poi', input.id)
			journalDeleted(ctx.session.user.id, 'poiType', existing)
		}),
})
