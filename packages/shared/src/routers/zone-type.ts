import { asc, db, eq, zoneTypes } from '@faufil/db'
import {
	createZoneTypeInputSchema,
	generateId,
	nextPosition,
	renumber,
	reorderZoneTypesInputSchema,
	updateZoneTypeInputSchema,
	validateReorder,
	zoneTypeSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership, requireOperationRole } from '../authorization'
import { insertReturning, updateReturning } from '../db-helpers'
import { journalCreated, journalDeleted, journalUpdated } from '../operation-object-journal'
import { protectedProcedure, router } from '../trpc'
import { deleteTypeUnlessUsed } from '../type-in-use'

// Operation-scoped copy of an Organization's zoneTypeTemplates — same gate
// reasoning as assetTypeRouter/poiTypeRouter.
type Session = Parameters<typeof requireOperationRole>[0]
const requireZoneTypeEditScope = (session: Session, operationId: string) =>
	requireOperationRole(session, operationId, ['ADMIN', 'EDITOR'])

export const zoneTypeRouter = router({
	create: protectedProcedure
		.input(createZoneTypeInputSchema)
		.output(zoneTypeSchema)
		.mutation(async ({ ctx, input }) => {
			await requireZoneTypeEditScope(ctx.session, input.operationId)

			// A new entry lands at the end of the catalog.
			const existing = await db
				.select({ position: zoneTypes.position })
				.from(zoneTypes)
				.where(eq(zoneTypes.operationId, input.operationId))

			const row = await insertReturning(
				db
					.insert(zoneTypes)
					.values({
						position: nextPosition(existing.map((row) => row.position)),
						id: generateId(),
						operationId: input.operationId,
						name: input.name,
						strokeColor: input.strokeColor,
						strokeStyle: input.strokeStyle,
						strokeWidth: input.strokeWidth,
						fillColor: input.fillColor ?? null,
						defaultKind: input.defaultKind ?? 'information',
					})
					.returning(),
			)
			return journalCreated(ctx.session.user.id, 'zoneType', row)
		}),

	// Sorted server-side with a stable tie-break.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(zoneTypeSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			return db
				.select()
				.from(zoneTypes)
				.where(eq(zoneTypes.operationId, input.operationId))
				.orderBy(asc(zoneTypes.position), asc(zoneTypes.createdAt), asc(zoneTypes.id))
		}),

	// See zone-type-template.ts's `reorder`; the
	// Operation's copy reorders on the same contract, independently of its source.
	reorder: protectedProcedure
		.input(reorderZoneTypesInputSchema)
		.output(z.array(zoneTypeSchema))
		.mutation(async ({ ctx, input }) => {
			await requireZoneTypeEditScope(ctx.session, input.operationId)

			const scope = await db
				.select({ id: zoneTypes.id })
				.from(zoneTypes)
				.where(eq(zoneTypes.operationId, input.operationId))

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
					await tx.update(zoneTypes).set({ position }).where(eq(zoneTypes.id, id))
				}
			})

			return db
				.select()
				.from(zoneTypes)
				.where(eq(zoneTypes.operationId, input.operationId))
				.orderBy(asc(zoneTypes.position), asc(zoneTypes.createdAt), asc(zoneTypes.id))
		}),

	update: protectedProcedure
		.input(updateZoneTypeInputSchema)
		.output(zoneTypeSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(zoneTypes).where(eq(zoneTypes.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireZoneTypeEditScope(ctx.session, existing.operationId)

			const { id, ...changes } = input
			const row = await updateReturning(
				db.update(zoneTypes).set(changes).where(eq(zoneTypes.id, id)).returning(),
			)
			return journalUpdated(ctx.session.user.id, 'zoneType', existing, row, changes)
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(zoneTypes).where(eq(zoneTypes.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireZoneTypeEditScope(ctx.session, existing.operationId)
			await deleteTypeUnlessUsed('zone', input.id)
			journalDeleted(ctx.session.user.id, 'zoneType', existing)
		}),
})
