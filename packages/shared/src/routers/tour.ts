import {
	and,
	assets,
	db,
	eq,
	inArray,
	isNull,
	operations,
	poiAssignments,
	pointsOfInterest,
	tourStops,
} from '@faufil/db'
import {
	TOUR_GESTURE_ABANDONED,
	generateId,
	isMemberLevelOperationRole,
	poiAssignmentSchema,
	tourAddStopInputSchema,
	tourAdvanceInputSchema,
	tourAssetInputSchema,
	tourDeleteAllInputSchema,
	tourListInputSchema,
	tourReorderInputSchema,
	tourStopIdInputSchema,
	tourStopSchema,
	tourWithLegsSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { getOperationRole, requireOperationMembership } from '../authorization'
import { isCurrentCrewOfAsset } from '../poi-assignment-routing'
import { advanceTour, logTourGesture, renumber, stopsOf } from '../tour-advance'
import { isPaused } from '../tour-gestures'
import { listTours } from '../tour-routes'
import { protectedProcedure, router } from '../trpc'
import { runPoiAssignmentDispatchSideEffects } from './poi-assignment'

// The Tournées: per Moyen, the active Dépêche (head) then its POI
// planifiés (`tour_stops`). The head is never stored here and never moved by this router,
// except `advance`, which promotes the first stop to a fresh Dépêche.

// What a crew member (MEMBER/ACTEUR on their own Moyen) may do depends on the gesture:
// adding needs the self-assignment toggle, reordering its own toggle,
// removing and advancing need none. Admin/Éditeur may always, on any Moyen.
type CrewGate = 'always' | 'fieldPoiSelfAssignmentEnabled' | 'fieldTourReorderEnabled'
type Gesture = { crew: CrewGate | null }

async function requireTourWriteAccess(
	session: Parameters<typeof getOperationRole>[0],
	assetId: string,
	gesture: Gesture,
) {
	const [asset] = await db.select().from(assets).where(eq(assets.id, assetId))
	if (!asset) throw new TRPCError({ code: 'NOT_FOUND' })
	const [operation] = await db.select().from(operations).where(eq(operations.id, asset.operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })

	const role = await getOperationRole(session, asset.operationId)
	const privileged = role === 'ADMIN' || role === 'EDITOR'
	if (!privileged) {
		if (gesture.crew === null || !isMemberLevelOperationRole(role)) {
			throw new TRPCError({ code: 'FORBIDDEN' })
		}
		if (gesture.crew !== 'always' && !operation[gesture.crew]) {
			throw new TRPCError({ code: 'FORBIDDEN' })
		}
		if (!(await isCurrentCrewOfAsset(session.user.id, assetId))) {
			throw new TRPCError({ code: 'FORBIDDEN' })
		}
	}
	// A closed Operation closes its Tournées with it.
	if (operation.status === 'CLOSED') {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'This Operation is closed' })
	}
	return { asset, operation, privileged }
}

async function requireAdminOrEditor(
	session: Parameters<typeof getOperationRole>[0],
	operationId: string,
) {
	const role = await getOperationRole(session, operationId)
	if (role !== 'ADMIN' && role !== 'EDITOR') throw new TRPCError({ code: 'FORBIDDEN' })
	const [operation] = await db.select().from(operations).where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	if (operation.status === 'CLOSED') {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'This Operation is closed' })
	}
}

async function poiNameOf(poiId: string) {
	const [poi] = await db.select().from(pointsOfInterest).where(eq(pointsOfInterest.id, poiId))
	return poi
}

async function requireStop(id: string) {
	const [stop] = await db.select().from(tourStops).where(eq(tourStops.id, id))
	if (!stop) throw new TRPCError({ code: 'NOT_FOUND' })
	return stop
}

export const tourRouter = router({
	// The Tournées of the Operation, with the itineraries of their planned legs.
	list: protectedProcedure
		.input(tourListInputSchema)
		.output(z.array(tourWithLegsSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			return listTours(ctx.session, input.operationId)
		}),

	// Appends a POI at the end of the Moyen's Tournée, pinned.
	addStop: protectedProcedure
		.input(tourAddStopInputSchema)
		.output(tourStopSchema)
		.mutation(async ({ ctx, input }) => {
			const { asset } = await requireTourWriteAccess(ctx.session, input.assetId, {
				crew: 'fieldPoiSelfAssignmentEnabled',
			})
			const poi = await poiNameOf(input.poiId)
			if (!poi || poi.operationId !== asset.operationId) throw new TRPCError({ code: 'NOT_FOUND' })

			// A POI is in a single Tournée: planned elsewhere, or already this Moyen's head.
			const [planned] = await db.select().from(tourStops).where(eq(tourStops.poiId, input.poiId))
			if (planned) {
				throw new TRPCError({ code: 'CONFLICT', message: 'POI already in a Tour' })
			}
			const [head] = await db
				.select()
				.from(poiAssignments)
				.where(and(eq(poiAssignments.assetId, input.assetId), isNull(poiAssignments.endedAt)))
			if (head?.poiId === input.poiId) {
				throw new TRPCError({ code: 'CONFLICT', message: 'POI is already the active dispatch' })
			}

			const stop = await db.transaction(async (tx) => {
				const existing = await stopsOf(tx, input.assetId)
				const rank = (existing.at(-1)?.rank ?? 0) + 1
				const [inserted] = await tx
					.insert(tourStops)
					.values({
						id: generateId(),
						operationId: asset.operationId,
						assetId: input.assetId,
						poiId: input.poiId,
						rank,
						pinned: true,
						createdByUserId: ctx.session.user.id,
					})
					.returning()
				if (!inserted) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
				return inserted
			})
			logTourGesture({
				operationId: asset.operationId,
				actorId: ctx.session.user.id,
				assetId: asset.id,
				assetName: asset.name,
				description: `${poi.name} ajouté.`,
			})
			return stop
		}),

	removeStop: protectedProcedure
		.input(tourStopIdInputSchema)
		.output(z.object({ id: z.string().uuid() }))
		.mutation(async ({ ctx, input }) => {
			const stop = await requireStop(input.id)
			const { asset } = await requireTourWriteAccess(ctx.session, stop.assetId, { crew: 'always' })
			await db.transaction(async (tx) => {
				await tx.delete(tourStops).where(eq(tourStops.id, stop.id))
				const rest = await stopsOf(tx, stop.assetId)
				await renumber(
					tx,
					rest.map((row) => row.id),
				)
			})
			const poi = await poiNameOf(stop.poiId)
			logTourGesture({
				operationId: asset.operationId,
				actorId: ctx.session.user.id,
				assetId: asset.id,
				assetName: asset.name,
				description: `${poi?.name ?? stop.poiId} retiré.`,
			})
			return { id: stop.id }
		}),

	// `stopIds` is the complete new order of the planned stops. The head (active Dépêche)
	// is not a stop, so it can't appear in it and is never moved.
	reorder: protectedProcedure
		.input(tourReorderInputSchema)
		.output(z.array(tourStopSchema))
		.mutation(async ({ ctx, input }) => {
			const { asset } = await requireTourWriteAccess(ctx.session, input.assetId, {
				crew: 'fieldTourReorderEnabled',
			})
			const result = await db.transaction(async (tx) => {
				const current = await stopsOf(tx, input.assetId)
				const same =
					current.length === input.stopIds.length &&
					new Set(input.stopIds).size === input.stopIds.length &&
					current.every((row) => input.stopIds.includes(row.id))
				if (!same) {
					throw new TRPCError({
						code: 'BAD_REQUEST',
						message: 'stopIds must list exactly the Moyen planned stops',
					})
				}
				await renumber(tx, input.stopIds)
				return stopsOf(tx, input.assetId)
			})
			logTourGesture({
				operationId: asset.operationId,
				actorId: ctx.session.user.id,
				assetId: asset.id,
				assetName: asset.name,
				description: 'ordre modifié.',
			})
			return result
		}),

	pin: protectedProcedure
		.input(tourStopIdInputSchema)
		.output(tourStopSchema)
		.mutation(({ ctx, input }) => setPinned(ctx.session, input.id, true)),

	unpin: protectedProcedure
		.input(tourStopIdInputSchema)
		.output(tourStopSchema)
		.mutation(({ ctx, input }) => setPinned(ctx.session, input.id, false)),

	// Frees the Moyen's planned POIs; the active Dépêche is untouched.
	delete: protectedProcedure
		.input(tourAssetInputSchema)
		.output(z.object({ deleted: z.number().int() }))
		.mutation(async ({ ctx, input }) => {
			const { asset } = await requireTourWriteAccess(ctx.session, input.assetId, { crew: null })
			const deleted = await db
				.delete(tourStops)
				.where(eq(tourStops.assetId, input.assetId))
				.returning({ id: tourStops.id })
			if (deleted.length > 0) {
				logTourGesture({
					operationId: asset.operationId,
					actorId: ctx.session.user.id,
					assetId: asset.id,
					assetName: asset.name,
					description: `tournée supprimée (${deleted.length} POI libérés).`,
				})
			}
			return { deleted: deleted.length }
		}),

	deleteAll: protectedProcedure
		.input(tourDeleteAllInputSchema)
		.output(z.object({ deleted: z.number().int() }))
		.mutation(async ({ ctx, input }) => {
			await requireAdminOrEditor(ctx.session, input.operationId)
			const deleted = await db
				.delete(tourStops)
				.where(eq(tourStops.operationId, input.operationId))
				.returning({ assetId: tourStops.assetId })
			const perAsset = new Map<string, number>()
			for (const row of deleted) perAsset.set(row.assetId, (perAsset.get(row.assetId) ?? 0) + 1)
			if (perAsset.size > 0) {
				const names = await db
					.select({ id: assets.id, name: assets.name })
					.from(assets)
					.where(inArray(assets.id, [...perAsset.keys()]))
				for (const { id, name } of names) {
					logTourGesture({
						operationId: input.operationId,
						actorId: ctx.session.user.id,
						assetId: id,
						assetName: name,
						description: `tournée supprimée (${perAsset.get(id)} POI libérés).`,
					})
				}
			}
			return { deleted: deleted.length }
		}),

	// « Naviguer vers le point suivant »: the first planned POI becomes the
	// Moyen's active Dépêche, through the same side effects as `poiAssignment.assign`
	// (route, `en_route`, Journal, Notification). Refused while the current Dépêche
	// hasn't arrived; a cancelled or arrived one leaves the Moyen free to advance.
	advance: protectedProcedure
		.input(tourAdvanceInputSchema)
		.output(poiAssignmentSchema)
		.mutation(async ({ ctx, input }) => {
			const { asset } = await requireTourWriteAccess(ctx.session, input.assetId, { crew: 'always' })
			const isCrew = await isCurrentCrewOfAsset(ctx.session.user.id, input.assetId)
			// During a Pause the Tournée is kept, nothing starts.
			if (await isPaused(input.assetId)) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'The Moyen is paused' })
			}

			const now = new Date()
			const result = await advanceTour({
				assetId: input.assetId,
				operationId: asset.operationId,
				acknowledged: isCrew,
				// A gesture queued without network keeps its own time, never a future one.
				startedAt: input.startedAt && input.startedAt < now ? input.startedAt : now,
				gesture:
					input.id && input.poiId
						? { id: input.id, poiId: input.poiId, fromDispatchId: input.fromDispatchId }
						: undefined,
			})
			if (result.kind === 'existing') return result.row
			if (result.kind === 'abandoned') {
				throw new TRPCError({ code: 'CONFLICT', message: TOUR_GESTURE_ABANDONED })
			}
			if (result.kind === 'notArrived') {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: 'The active dispatch has not arrived yet',
				})
			}
			if (result.kind === 'noStop' || result.kind === 'stale') {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'No next stop in the Tour' })
			}
			if (result.kind === 'poiMissing') throw new TRPCError({ code: 'NOT_FOUND' })
			const promoted = result

			await runPoiAssignmentDispatchSideEffects({
				row: promoted.row,
				actorId: ctx.session.user.id,
				assetName: asset.name,
				destinationName: promoted.poi.name,
				destination: { lat: promoted.poi.lat, lon: promoted.poi.lon },
			})
			logTourGesture({
				operationId: asset.operationId,
				actorId: ctx.session.user.id,
				assetId: asset.id,
				assetName: asset.name,
				description: `point suivant : ${promoted.poi.name}.`,
			})
			return promoted.row
		}),
})

async function setPinned(
	session: Parameters<typeof getOperationRole>[0],
	id: string,
	pinned: boolean,
) {
	const stop = await requireStop(id)
	const { asset } = await requireTourWriteAccess(session, stop.assetId, { crew: null })
	const [updated] = await db
		.update(tourStops)
		.set({ pinned })
		.where(eq(tourStops.id, id))
		.returning()
	if (!updated) throw new TRPCError({ code: 'NOT_FOUND' })
	const poi = await poiNameOf(stop.poiId)
	logTourGesture({
		operationId: asset.operationId,
		actorId: session.user.id,
		assetId: asset.id,
		assetName: asset.name,
		description: `${poi?.name ?? stop.poiId} ${pinned ? 'épinglé' : 'désépinglé'}.`,
	})
	return updated
}
