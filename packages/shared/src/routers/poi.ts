import {
	and,
	db,
	eq,
	exists,
	importBatches,
	isNotNull,
	isNull,
	not,
	operations,
	or,
	poiAssignments,
	poiTypes,
	pointsOfInterest,
} from '@faufil/db'
import {
	createPoiInputSchema,
	generateId,
	isMemberLevelOperationRole,
	poiSchema,
	updatePoiInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { getOperationRole, requireOperationMembership } from '../authorization'
import { reportBackgroundFailure } from '../background-task'
import { requireEntityInOperation, requireRow } from '../db-helpers'
import {
	recomputeAssignmentsCrossingDangerousPoi,
	recomputePoiAssignmentsForMovedPoi,
} from '../poi-assignment-routing'
import { computeAndStoreReverseGeocode } from '../poi-geocoding'
import { emitPoiCreated, emitPoiDeleted, emitPoiUpdated } from '../realtime-events'
import { logSystemEvent } from '../system-journal'
import { removePoisFromTours, reorderTourOfPoi } from '../tour-gestures'
import { protectedProcedure, router } from '../trpc'

// poi.create's authorization: Admin/Éditeur can always create
// (unconditional, as before this ticket); a Membre can too, but only while
// the Operation's `fieldPoiCreationEnabled` toggle is on — a second door
// alongside the first, not a replacement for it. A Point d'intérêt isn't tied
// to one Organization's Assets the way Team/Asset writes are, so
// this stays a plain Operation-Role gate, never `requireOperationEditScope`.
// Returns which door the caller came through: only the field door's own POIs
// get `createdByUserId` stamped (see points_of_interest.createdByUserId's own
// comment), which is what `requirePoiWriteScope` below keys its
// creator-may-edit-their-own-POI rule on.
async function resolvePoiCreateDoor(
	session: Parameters<typeof getOperationRole>[0],
	operationId: string,
): Promise<'admin' | 'field'> {
	const role = await getOperationRole(session, operationId)
	if (role === 'ADMIN' || role === 'EDITOR') return 'admin'
	// ACTEUR takes the same field POI-creation door as MEMBER.
	if (isMemberLevelOperationRole(role)) {
		const [operation] = await db.select().from(operations).where(eq(operations.id, operationId))
		if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
		if (!operation.fieldPoiCreationEnabled) throw new TRPCError({ code: 'FORBIDDEN' })
		return 'field'
	}
	throw new TRPCError({ code: 'FORBIDDEN' })
}

// poi.update/delete's authorization: Admin/Éditeur can always
// act on any POI (unconditional, as before this ticket); in addition, the
// POI's own creator (through the field door above) can act on their own POI
// only, never one created by someone else. Deliberately doesn't re-check
// `fieldPoiCreationEnabled` — once created, this right doesn't depend on the
// toggle staying on; disabling it only blocks new creations.
async function requirePoiWriteScope(
	session: Parameters<typeof getOperationRole>[0],
	operationId: string,
	existing: { createdByUserId: string | null },
): Promise<void> {
	const role = await getOperationRole(session, operationId)
	if (role === 'ADMIN' || role === 'EDITOR') return
	// The creator keeps this right only while still at least Membre:
	// removed from the Operation or demoted to Observateur, they lose it.
	if (
		isMemberLevelOperationRole(role) &&
		existing.createdByUserId &&
		existing.createdByUserId === session.user.id
	)
		return
	throw new TRPCError({ code: 'FORBIDDEN' })
}

export const poiRouter = router({
	create: protectedProcedure
		.input(createPoiInputSchema)
		.output(poiSchema)
		.mutation(async ({ ctx, input }) => {
			const door = await resolvePoiCreateDoor(ctx.session, input.operationId)

			// The POI Type must belong to this Operation:
			// an unknown or foreign poiTypeId used to reach the insert below unchecked
			// and fail as an uncaught FK violation (500) instead of a business error.
			const poiType = await requireEntityInOperation(
				db.select().from(poiTypes).where(eq(poiTypes.id, input.poiTypeId)),
				input.operationId,
			)
			// A POI's `dangerous` defaults to its chosen POI Type's
			// default when the placer didn't set it explicitly (an explicit value,
			// including `false`, always wins). Snapshot-copied here, then independent.
			const dangerous = input.dangerous ?? poiType.dangerous

			// A client may fix the id before its first attempt so a retry after an
			// unknown outcome (app killed between request and response) is the same row
			// rather than a second POI.
			const id = input.id ?? generateId()
			const inserted = await db
				.insert(pointsOfInterest)
				.values({
					id,
					operationId: input.operationId,
					name: input.name,
					poiTypeId: input.poiTypeId,
					lat: input.lat,
					lon: input.lon,
					dangerous,
					createdByUserId: door === 'field' ? ctx.session.user.id : null,
				})
				// The replay case. `doNothing` rather than an update: a resend is the same
				// creation reaching us twice, not an edit — whatever happened to the POI in
				// between (moved, renamed, flagged) belongs to whoever did it, and must not
				// be silently reverted by a straggler from the queue.
				.onConflictDoNothing({ target: pointsOfInterest.id })
				.returning({ id: pointsOfInterest.id })
			const isReplay = inserted.length === 0

			const [existingRow] = await db
				.select()
				.from(pointsOfInterest)
				.where(eq(pointsOfInterest.id, id))
			const row = requireRow(existingRow)

			// A supplied id that collides with a POI of another Operation is NOT a replay —
			// it is a request to read a row the caller may have no business seeing. The
			// door was checked against `input.operationId`, not against this row's. Refuse
			// rather than return it: a client-chosen key must never become a way to fetch
			// arbitrary POIs by guessing ids.
			if (isReplay && row.operationId !== input.operationId) {
				throw new TRPCError({ code: 'CONFLICT', message: 'POI id already used elsewhere.' })
			}

			// A genuine replay returns the existing POI and stops here: re-logging,
			// re-emitting and re-triggering route recomputation would turn one creation into
			// two events for every team watching.
			if (isReplay) return row

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'POI_CREATED',
				description: `${row.name} créé.`,
				visibility: 'OPERATION',
				targetType: 'poi',
				targetId: row.id,
				targetLabel: row.name,
			})
			emitPoiCreated(row)
			// reverse-geocode the POI's coordinates into a readable address,
			// off the critical path: the creation response above already went out.
			// Unconditional, same as the ADR specifies for `create` (unlike `update`,
			// which only recomputes when the coordinates actually change).
			if (row.lat !== null && row.lon !== null) {
				computeAndStoreReverseGeocode(row.id, { lat: row.lat, lon: row.lon }).catch((error) =>
					reportBackgroundFailure('poi.reverse-geocode', { poiId: row.id }, error),
				)
			}
			// A POI placed already `dangerous` is an obstacle from the start;
			// recompute any active route that crosses its exclusion circle.
			// Fire-and-forget, same precedent as the moved-POI trigger in `update`.
			if (row.dangerous && row.lat !== null && row.lon !== null) {
				recomputeAssignmentsCrossingDangerousPoi(row.operationId, {
					id: row.id,
					lat: row.lat,
					lon: row.lon,
				}).catch((error) =>
					reportBackgroundFailure('poi.recompute-crossing-dangerous', { poiId: row.id }, error),
				)
			}
			return row
		}),

	// The one place the temporary-POI visibility rule lives: a POI is
	// returned if it isn't `temporary`, or if some dispatch still actively targets it
	// (`ended_at IS NULL`). Both apps, the map, the volet, its "n sur N" counters
	// and App Terrain's offline cache inherit this without knowing it exists —
	// they all read `poi.list`. Never deleted (see `points_of_interest.temporary`'s own
	// comment): a POI that stops matching this predicate simply stops being listed, its
	// row and every `poi_assignments`/`poi_assignment_routes` row that references it stay
	// intact for the Journal and Remontée dans le temps to resolve.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(poiSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const activeDispatchOnThisPoi = db
				.select({ id: poiAssignments.id })
				.from(poiAssignments)
				.where(and(eq(poiAssignments.poiId, pointsOfInterest.id), isNull(poiAssignments.endedAt)))
			// /§7 — a POI archived by `importBatch.delete` (a
			// referenced object it couldn't hard-delete) or belonging to an
			// archived Lot d'import never appears here again, active
			// dispatch or not: both are a deliberate, shared "leave the map"
			// decision, unlike `temporary`'s own reversible visibility rule above.
			const batchIsArchived = db
				.select({ id: importBatches.id })
				.from(importBatches)
				.where(
					and(
						eq(importBatches.id, pointsOfInterest.importBatchId),
						isNotNull(importBatches.archivedAt),
					),
				)
			return db
				.select()
				.from(pointsOfInterest)
				.where(
					and(
						eq(pointsOfInterest.operationId, input.operationId),
						or(eq(pointsOfInterest.temporary, false), exists(activeDispatchOnThisPoi)),
						isNull(pointsOfInterest.archivedAt),
						or(isNull(pointsOfInterest.importBatchId), not(exists(batchIsArchived))),
					),
				)
		}),

	update: protectedProcedure
		.input(updatePoiInputSchema)
		.output(poiSchema)
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(pointsOfInterest)
				.where(eq(pointsOfInterest.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requirePoiWriteScope(ctx.session, existing.operationId, existing)

			// A changed poiTypeId must stay within this POI's own Operation.
			if (input.poiTypeId !== undefined) {
				await requireEntityInOperation(
					db.select().from(poiTypes).where(eq(poiTypes.id, input.poiTypeId)),
					existing.operationId,
				)
			}

			const { id, ...changes } = input
			await db.update(pointsOfInterest).set(changes).where(eq(pointsOfInterest.id, id))

			const [row] = await db.select().from(pointsOfInterest).where(eq(pointsOfInterest.id, id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'POI_UPDATED',
				description: `${row.name} modifié.`,
				visibility: 'OPERATION',
				targetType: 'poi',
				targetId: row.id,
				targetLabel: row.name,
			})
			emitPoiUpdated(row)
			// A deliberate coordinate edit recomputes every active
			// dispatch pointed at this POI unconditionally, no distance threshold
			// (unlike the GPS-driven checks elsewhere in poi-assignment.ts). Only
			// when lat/lon actually changed — renaming a POI or toggling `dangerous`
			// has no route to recompute. Fire-and-forget, same precedent as every
			// other route (re)computation trigger: an ORS call shouldn't hold up
			// this response.
			// A planned POI that moved or turned dangerous reorders its Tournée.
			if (
				row.lat !== existing.lat ||
				row.lon !== existing.lon ||
				(row.dangerous && !existing.dangerous)
			) {
				reorderTourOfPoi(row.id, ctx.session.user.id, 'POI déplacé ou dangereux').catch((error) =>
					reportBackgroundFailure('tour.reorder-of-poi', { poiId: row.id }, error),
				)
			}
			if (row.lat !== existing.lat || row.lon !== existing.lon) {
				recomputePoiAssignmentsForMovedPoi(row.id).catch((error) =>
					reportBackgroundFailure('poi.recompute-assignments-moved', { poiId: row.id }, error),
				)
				// A moved POI's address is recomputed too, unconditionally
				// discarding whatever the coordinates before this edit resolved to.
				if (row.lat !== null && row.lon !== null) {
					computeAndStoreReverseGeocode(row.id, { lat: row.lat, lon: row.lon }).catch((error) =>
						reportBackgroundFailure('poi.reverse-geocode', { poiId: row.id }, error),
					)
				}
			}
			// The obstacle-direction trigger: this POI *became* a dangerous
			// obstacle (flag flipped on) or *moved while dangerous*, so recompute any
			// OTHER active route that now crosses its exclusion circle. Distinct from the
			// moved-POI trigger above (which recomputes dispatches pointed *at* this POI).
			// The un-flag direction (dangerous→false) is deliberately not triggered — a
			// route staying valid-but-suboptimal is fine, only a route crossing a new
			// obstacle isn't (acceptance criterion 3).
			if (
				row.dangerous &&
				row.lat !== null &&
				row.lon !== null &&
				(!existing.dangerous || row.lat !== existing.lat || row.lon !== existing.lon)
			) {
				recomputeAssignmentsCrossingDangerousPoi(row.operationId, {
					id: row.id,
					lat: row.lat,
					lon: row.lon,
				}).catch((error) =>
					reportBackgroundFailure('poi.recompute-crossing-dangerous', { poiId: row.id }, error),
				)
			}
			return row
		}),

	delete: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db
				.select()
				.from(pointsOfInterest)
				.where(eq(pointsOfInterest.id, input.id))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			await requirePoiWriteScope(ctx.session, existing.operationId, existing)

			await removePoisFromTours([existing.id], ctx.session.user.id)
			await db.delete(pointsOfInterest).where(eq(pointsOfInterest.id, input.id))

			logSystemEvent({
				operationId: existing.operationId,
				actorId: ctx.session.user.id,
				code: 'POI_DELETED',
				description: `${existing.name} supprimé.`,
				visibility: 'OPERATION',
				targetType: 'poi',
				targetId: existing.id,
				targetLabel: existing.name,
			})
			emitPoiDeleted(existing.id, existing.operationId)
		}),
})
