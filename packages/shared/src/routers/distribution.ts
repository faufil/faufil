import {
	and,
	assets,
	db,
	eq,
	inArray,
	isNull,
	poiAssignments,
	pointsOfInterest,
	sql,
	tourStops,
} from '@faufil/db'
import {
	type TourStop,
	distributionApplyInputSchema,
	distributionEvaluateOrderInputSchema,
	distributionEvaluatedOrderSchema,
	distributionProposalSchema,
	distributionProposeInputSchema,
	generateId,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationRole } from '../authorization'
import { computeStateToken, proposeDistribution } from '../distribution-planner'
import { requireOpenOperation } from '../require-open-operation'
import { lockAssetDispatch } from '../subject-locks'
import { logTourGesture } from '../tour-advance'
import { evaluateTourOrder } from '../tour-order-evaluation'
import { protectedProcedure, router } from '../trpc'

// §4 — « Nouveau routage », Admin and Éditeur only. `apply` replays it.

const appliedTourSchema = z.object({
	assetId: z.string().uuid(),
	added: z.number().int(),
	removed: z.number().int(),
	reordered: z.boolean(),
})

function plural(count: number, one: string, many: string) {
	return `${count} ${count === 1 ? one : many}`
}

// What the crew reads in « Tournée mise à jour ».
function describeChange(change: { added: number; removed: number; reordered: boolean }) {
	const parts: string[] = []
	if (change.added > 0) parts.push(plural(change.added, 'POI ajouté', 'POI ajoutés'))
	if (change.removed > 0) parts.push(plural(change.removed, 'POI retiré', 'POI retirés'))
	if (change.reordered) parts.push('ordre modifié')
	return `répartition : ${parts.join(', ')}.`
}

export const distributionRouter = router({
	// A mutation rather than a query: it calls ORS, and the selection can be long. No write.
	propose: protectedProcedure
		.input(distributionProposeInputSchema)
		.output(distributionProposalSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])
			await requireOpenOperation(input.operationId)
			return proposeDistribution(input)
		}),

	// The times of an order changed by hand in step 2, kept as it is. No write.
	evaluateOrder: protectedProcedure
		.input(distributionEvaluateOrderInputSchema)
		.output(distributionEvaluatedOrderSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])
			await requireOpenOperation(input.operationId)
			return evaluateTourOrder(input)
		}),

	// Named `applyProposal`: `apply` is a reserved word of tRPC routers.
	applyProposal: protectedProcedure
		.input(distributionApplyInputSchema)
		.output(z.array(appliedTourSchema))
		.mutation(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])
			const actorId = ctx.session.user.id
			const assetIds = [...new Set(input.assetIds)]
			const poiIds = [...new Set(input.poiIds)]
			const tourAssetIds = input.tours.map((tour) => tour.assetId)
			const tourPoiIds = input.tours.flatMap((tour) => tour.poiIds)
			if (
				new Set(tourAssetIds).size !== tourAssetIds.length ||
				new Set(tourPoiIds).size !== tourPoiIds.length ||
				tourAssetIds.some((id) => !assetIds.includes(id))
			) {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: 'Each Moyen and each POI may appear once, and only Moyens chosen for it',
				})
			}

			// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing, the checks before the write read as one transaction
			const outcome = await db.transaction(async (tx) => {
				// Two applies on one Operation queue up; a Dépêche on one of its Moyens waits.
				await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${input.operationId}))`)
				await lockAssetDispatch(tx, tourAssetIds)

				await requireOpenOperation(input.operationId, tx)
				const token = await computeStateToken(input.operationId, assetIds, poiIds, tx)
				if (token !== input.stateToken) {
					throw new TRPCError({
						code: 'CONFLICT',
						message: 'A Dépêche or a Tournée changed since the proposal: compute it again',
					})
				}

				const assetRows =
					tourAssetIds.length > 0
						? await tx
								.select({ id: assets.id, name: assets.name })
								.from(assets)
								.where(
									and(eq(assets.operationId, input.operationId), inArray(assets.id, tourAssetIds)),
								)
						: []
				if (assetRows.length !== tourAssetIds.length) throw new TRPCError({ code: 'NOT_FOUND' })

				if (tourPoiIds.length > 0) {
					const poiRows = await tx
						.select({ id: pointsOfInterest.id })
						.from(pointsOfInterest)
						.where(
							and(
								eq(pointsOfInterest.operationId, input.operationId),
								inArray(pointsOfInterest.id, tourPoiIds),
							),
						)
					if (poiRows.length !== tourPoiIds.length) throw new TRPCError({ code: 'NOT_FOUND' })
					// A Répartition never takes a POI that is somebody's active Dépêche (§4).
					const heldHeads = await tx
						.select({ poiId: poiAssignments.poiId })
						.from(poiAssignments)
						.where(and(isNull(poiAssignments.endedAt), inArray(poiAssignments.poiId, tourPoiIds)))
					if (heldHeads.length > 0) {
						throw new TRPCError({ code: 'CONFLICT', message: 'A POI is an active Dépêche' })
					}
				}

				const existing = tourAssetIds.length
					? await tx.select().from(tourStops).where(inArray(tourStops.assetId, tourAssetIds))
					: []
				const stopsOfAsset = (assetId: string) =>
					existing.filter((stop) => stop.assetId === assetId).sort((a, b) => a.rank - b.rank)

				// The client replays a proposal: every POI written is one it asked about, or one the
				// Moyen already carried (unpinned stops of a ticked Moyen may change Moyen).
				const inPlay = new Set([...poiIds, ...existing.map((stop) => stop.poiId)])
				if (tourPoiIds.some((poiId) => !inPlay.has(poiId))) {
					throw new TRPCError({
						code: 'BAD_REQUEST',
						message: 'A POI was not part of the selection',
					})
				}

				// Pinned stops stay with their Moyen; a POI taken elsewhere must be free.
				const keptElsewhere = tourPoiIds.length
					? await tx.select().from(tourStops).where(inArray(tourStops.poiId, tourPoiIds))
					: []
				for (const row of keptElsewhere) {
					if (!tourAssetIds.includes(row.assetId)) {
						throw new TRPCError({
							code: 'CONFLICT',
							message: 'A POI is planned in another Tournée',
						})
					}
				}
				for (const tour of input.tours) {
					for (const stop of stopsOfAsset(tour.assetId)) {
						if (stop.pinned && !tour.poiIds.includes(stop.poiId)) {
							throw new TRPCError({
								code: 'BAD_REQUEST',
								message: 'A pinned POI must stay in its Moyen Tournée',
							})
						}
					}
				}

				if (tourAssetIds.length > 0) {
					await tx.delete(tourStops).where(inArray(tourStops.assetId, tourAssetIds))
				}
				const changes: (z.infer<typeof appliedTourSchema> & { name: string })[] = []
				for (const tour of input.tours) {
					const before = stopsOfAsset(tour.assetId)
					const previous = new Map<string, TourStop>(before.map((stop) => [stop.poiId, stop]))
					if (tour.poiIds.length > 0) {
						await tx.insert(tourStops).values(
							tour.poiIds.map((poiId, index) => {
								const old = previous.get(poiId)
								return {
									id: old?.id ?? generateId(),
									operationId: input.operationId,
									assetId: tour.assetId,
									poiId,
									rank: index + 1,
									pinned: old?.pinned ?? false,
									createdByUserId: old?.createdByUserId ?? actorId,
								}
							}),
						)
					}
					const added = tour.poiIds.filter((poiId) => !previous.has(poiId)).length
					const removed = before.filter((stop) => !tour.poiIds.includes(stop.poiId)).length
					const kept = before.filter((stop) => tour.poiIds.includes(stop.poiId))
					const keptOrder = tour.poiIds.filter((poiId) => previous.has(poiId))
					const reordered = kept.some((stop, index) => stop.poiId !== keptOrder[index])
					const name = assetRows.find((row) => row.id === tour.assetId)?.name ?? tour.assetId
					changes.push({ assetId: tour.assetId, name, added, removed, reordered })
				}
				return changes
			})

			const changed = outcome.filter((tour) => tour.added > 0 || tour.removed > 0 || tour.reordered)
			for (const tour of changed) {
				logTourGesture({
					operationId: input.operationId,
					actorId,
					assetId: tour.assetId,
					assetName: tour.name,
					description: describeChange(tour),
				})
			}
			return outcome.map(({ name: _name, ...tour }) => tour)
		}),
})
