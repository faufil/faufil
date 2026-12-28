import { and, asc, db, eq, layers, mapLayers } from '@faufil/db'
import {
	createMapLayerInputSchema,
	generateId,
	mapLayerSchema,
	nextPosition,
	normalizeMapLayerLegendUrl,
	renumber,
	reorderMapLayersInputSchema,
	updateMapLayerInputSchema,
	validateReorder,
	withNormalizedLegendUrl,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { getOperationRole, requireOperationRole } from '../authorization'
import { insertReturning, requireEntityInOperation, updateReturning } from '../db-helpers'
import { journalCreated, journalDeleted, journalUpdated } from '../operation-object-journal'
import { sourcesForUser } from '../public-link-layer-scope'
import { protectedProcedure, router } from '../trpc'

// Operation-scoped copy of an
// Organization's mapLayerTemplates, copied once at operation.create (see
// operation.ts). `list` is now an ordinary Operation-scoped read: the old
// listForOperation's owning-Organization resolution and ownerless-Operation
// special case both disappear, since an Operation with no owner is simply
// created with no copies.
//
// Write gate stays Admin-only, unlike the Editor-inclusive Type catalogs on
// the same Paramètres screen (a calque's URL template is
// server-trusted input the browser fetches directly). Read stays open to any
// Operation role, Observer included — the public-demo service
// account is an `operationMembers` row with no Organization membership at
// all, so this must not gate on Organization role the way the Template tier
// does.
type Session = Parameters<typeof requireOperationRole>[0]
const requireMapLayerEditScope = (session: Session, operationId: string) =>
	requireOperationRole(session, operationId, ['ADMIN'])
async function requireEditableMapLayer(session: Session, id: string) {
	const [existing] = await db.select().from(mapLayers).where(eq(mapLayers.id, id))
	if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
	await requireMapLayerEditScope(session, existing.operationId)
	return existing
}

// The legacy Calques control only knows tile sources; an Image calée
// (kind 'image') is read through `layer.tree`.
function orderedLayersByOperation(operationId: string) {
	return db
		.select()
		.from(mapLayers)
		.where(and(eq(mapLayers.operationId, operationId), eq(mapLayers.kind, 'tiles')))
		.orderBy(asc(mapLayers.position), asc(mapLayers.createdAt), asc(mapLayers.id))
}

export const mapLayerRouter = router({
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(mapLayerSchema))
		.query(async ({ ctx, input }) => {
			const role = await getOperationRole(ctx.session, input.operationId)
			if (!role) throw new TRPCError({ code: 'FORBIDDEN' })
			const rows = await orderedLayersByOperation(input.operationId)
			return sourcesForUser(ctx.session.user.id, input.operationId, rows)
		}),

	create: protectedProcedure
		.input(createMapLayerInputSchema)
		.output(mapLayerSchema)
		.mutation(async ({ ctx, input }) => {
			await requireMapLayerEditScope(ctx.session, input.operationId)

			const layerId = input.layerId ?? null
			if (layerId) {
				await requireEntityInOperation(
					db.select().from(layers).where(eq(layers.id, layerId)),
					input.operationId,
				)
			}

			// A new entry lands at the end of its siblings.
			const existing = (
				await db
					.select({ position: mapLayers.position, layerId: mapLayers.layerId })
					.from(mapLayers)
					.where(eq(mapLayers.operationId, input.operationId))
			).filter((row) => row.layerId === layerId)

			const row = await insertReturning(
				db
					.insert(mapLayers)
					.values({
						id: generateId(),
						operationId: input.operationId,
						layerId,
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
			return journalCreated(ctx.session.user.id, 'mapLayer', row)
		}),

	update: protectedProcedure
		.input(updateMapLayerInputSchema)
		.output(mapLayerSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await requireEditableMapLayer(ctx.session, input.id)
			const { id, ...changes } = withNormalizedLegendUrl(input)
			const row = await updateReturning(
				db.update(mapLayers).set(changes).where(eq(mapLayers.id, id)).returning(),
			)
			return journalUpdated(ctx.session.user.id, 'mapLayer', existing, row, changes)
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const existing = await requireEditableMapLayer(ctx.session, input.id)
			// Deleting the Operation's copy touches no Template.
			await db.delete(mapLayers).where(eq(mapLayers.id, input.id))
			journalDeleted(ctx.session.user.id, 'mapLayer', existing)
		}),

	// The complete ordered list of ids for one Operation, renumbered 0..n-1 in a
	// transaction, rejected if it isn't exactly this Operation's own set — same
	// contract as the Template tier's reorder and the Type catalogs'.
	reorder: protectedProcedure
		.input(reorderMapLayersInputSchema)
		.output(z.array(mapLayerSchema))
		.mutation(async ({ ctx, input }) => {
			await requireMapLayerEditScope(ctx.session, input.operationId)

			const scope = await db
				.select({ id: mapLayers.id })
				.from(mapLayers)
				.where(and(eq(mapLayers.operationId, input.operationId), eq(mapLayers.kind, 'tiles')))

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
					await tx.update(mapLayers).set({ position }).where(eq(mapLayers.id, id))
				}
			})

			return orderedLayersByOperation(input.operationId)
		}),
})
