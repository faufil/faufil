import {
	and,
	assetPositions,
	assets,
	assignments,
	db,
	desc,
	eq,
	inArray,
	isNull,
	poiAssignmentRoutes,
	poiAssignments,
	pointsOfInterest,
} from '@faufil/db'
import {
	createPoiAssignmentInputSchema,
	generateId,
	placeTemporaryPoiAndDispatchInputSchema,
	poiAssignmentRouteSchema,
	poiAssignmentSchema,
	poiSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationMembership } from '../authorization'
import { reportBackgroundFailure } from '../background-task'
import { requireEntityInOperation, requireRow } from '../db-helpers'
import { notifyPoiAssignment } from '../notifications'
import {
	arrivalInstant,
	logPoiAssignmentEvent,
	markPoiAssignmentArrived,
	resolvePoiAssignmentEventContext,
} from '../poi-assignment-arrival'
import { findDispatchReplay, resolveDispatchDestination } from '../poi-assignment-destination'
import { computeAndStorePoiAssignmentRoute } from '../poi-assignment-route-compute'
import {
	applyMissionStatusTransition,
	isCurrentCrewOfAsset,
	requirePoiAssignmentEditScope,
	requirePoiAssignmentWriteScope,
	resolvePoiAssignmentDoor,
} from '../poi-assignment-routing'
import {
	emitPoiAssignmentAcknowledged,
	emitPoiAssignmentCreated,
	emitPoiAssignmentUnassigned,
	emitPoiCreated,
} from '../realtime-events'
import { endActiveDispatch, lockAssetDispatch } from '../subject-locks'
import { logSystemEvent } from '../system-journal'
import { placeTemporaryPoiAndDispatchTx } from '../temporary-poi'
import { keepTourAroundDirectDispatch, logTourNotice } from '../tour-gestures'
import { protectedProcedure, router } from '../trpc'
import { myCurrentTargetAssetProcedure } from './poi-assignment-target-asset'

// Shared by listForPoi/listActive/myCurrent below.
const poiAssignmentColumns = {
	id: poiAssignments.id,
	operationId: poiAssignments.operationId,
	poiId: poiAssignments.poiId,
	targetAssetId: poiAssignments.targetAssetId,
	assetId: poiAssignments.assetId,
	startedAt: poiAssignments.startedAt,
	endedAt: poiAssignments.endedAt,
	acknowledgedAt: poiAssignments.acknowledgedAt,
	arrivedAt: poiAssignments.arrivedAt,
	initialDistanceMeters: poiAssignments.initialDistanceMeters,
	createdAt: poiAssignments.createdAt,
	updatedAt: poiAssignments.updatedAt,
}

// recalculateRoute/unassign/acknowledge/markArrived's shared "load by id or 404" step.
async function getPoiAssignmentOrThrow(id: string) {
	const [existing] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, id))
	if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
	return existing
}

// The post-commit tail a freshly created dispatch runs no matter which door created it
// (`assign`, `placeAndDispatch`, the Tournée's next POI). The route
// computation is fire-and-forget: an ORS call shouldn't hold up the response.
// `actorId` null and `notifyAuthor` for the server's own passage (a detected fact).
export async function runPoiAssignmentDispatchSideEffects(params: {
	row: typeof poiAssignments.$inferSelect
	actorId: string | null
	notifyAuthor?: boolean
	autoAdvance?: boolean // The passage to the next point (tour-departure.ts)
	assetName: string
	destinationName: string
	destination: { lat: number | null; lon: number | null }
}) {
	const { row, actorId, assetName, destinationName, destination } = params
	notifyPoiAssignment({ ...row, destinationName, assetName })
	logSystemEvent({
		operationId: row.operationId,
		actorId,
		notifyAuthor: params.notifyAuthor,
		autoAdvance: params.autoAdvance,
		code: 'POI_ASSIGNMENT_CREATED',
		description: `${assetName} → ${destinationName}.`,
		visibility: 'OPERATION',
		targetType: 'poiAssignment',
		targetId: row.id,
		targetLabel: `${assetName} → ${destinationName}`,
	})
	// Live push onto the generic channel: App PC's second session picks this up off
	// `realtime.subscribe`, App Terrain's assigned crew off `realtime.subscribeField` (the
	// merged field channel).
	emitPoiAssignmentCreated(row)
	// Dispatch moves the Moyen to `en_route` (at dispatch, not at
	// `acknowledgedAt` which stays orthogonal). Sticky-guarded, so a paused/out-of-service
	// Moyen is left untouched.
	await applyMissionStatusTransition(row.operationId, row.assetId, 'en_route')
	computeAndStorePoiAssignmentRoute({
		poiAssignmentId: row.id,
		operationId: row.operationId,
		assetId: row.assetId,
		destination,
	}).catch((error) =>
		reportBackgroundFailure('poi-assignment.route', { poiAssignmentId: row.id }, error),
	)
}

export const poiAssignmentRouter = router({
	// An Asset has 0 or 1 active destination at a time — ending any existing active row
	// for this assetId (regardless of which destination) before inserting mirrors
	// `assignment.assign`'s exclusivity pattern, applied to the Asset side instead of the
	// User side. No exclusivity on the destination side: several Assets can be dispatched
	// to the same POI, or sent to converge on the same target Asset, at once (grilling
	// decision, extended unchanged to `targetAssetId`).
	//
	// The destination is polymorphic (`createPoiAssignmentInputSchema`'s own
	// refine already guarantees exactly one of poiId/targetAssetId is set): each branch
	// resolves its own operationId/name/coordinates, then converges on the same tail.
	assign: protectedProcedure
		.input(createPoiAssignmentInputSchema)
		.output(poiAssignmentSchema)
		.mutation(async ({ ctx, input }) => {
			const { operationId, destinationName, destination } = await resolveDispatchDestination(input)

			// The dispatched Asset must belong to the Operation the destination
			// just resolved to, checked *before* any role/crew decision keyed on it:
			// `resolvePoiAssignmentDoor`'s crew check below has no Operation filter of
			// its own, so a foreign Asset must never reach it, let alone the insert.
			const asset = await requireEntityInOperation(
				db.select().from(assets).where(eq(assets.id, input.assetId)),
				operationId,
			)

			// The self-service door only ever covered a POI destination
			// ("n'importe quel POI actif") — dispatching to a moving target Asset
			// stays on the unconditional Admin/Éditeur gate.
			let door: 'admin' | 'field' = 'admin'
			if (input.poiId !== undefined) {
				door = await resolvePoiAssignmentDoor(ctx.session, operationId, input.assetId)
			} else {
				await requirePoiAssignmentEditScope(ctx.session, operationId)
			}

			// One transaction under the Moyen's lock: two dispatches of the same
			// Moyen run one after the other, and a failed insert leaves the old one active.
			const outcome = await db.transaction(async (tx) => {
				await lockAssetDispatch(tx, input.assetId)
				// A genuine replay returns the existing dispatch and stops here: re-notifying,
				// re-logging and re-triggering route computation would turn one dispatch into
				// two events for every crew watching. Read under the lock, before the "close
				// the current dispatch" step, which would otherwise end that same dispatch.
				const replay = await findDispatchReplay(tx, input.id, operationId)
				if (replay) return { kind: 'replay', row: replay } as const

				const tourNotice = await keepTourAroundDirectDispatch(tx, {
					assetId: input.assetId,
					operationId,
					newPoiId: input.poiId ?? null,
				})
				await endActiveDispatch(tx, input.assetId)

				// `acknowledgedAt` pre-filled (= `startedAt`) only through the
				// self-assign door: asking someone to accuse receipt of a dispatch they just
				// made themselves is meaningless. The PC→terrain door leaves both at their
				// defaults (`acknowledgedAt` null until the explicit "J'ai vu").
				const now = new Date()
				const [inserted] = await tx
					.insert(poiAssignments)
					.values({
						id: input.id ?? generateId(),
						operationId,
						poiId: input.poiId ?? null,
						targetAssetId: input.targetAssetId ?? null,
						assetId: input.assetId,
						...(door === 'field' ? { startedAt: now, acknowledgedAt: now } : {}),
					})
					.returning()
				return { kind: 'created', row: requireRow(inserted), tourNotice } as const
			})
			if (outcome.kind === 'replay') return outcome.row
			const { row, tourNotice } = outcome

			if (tourNotice) await logTourNotice(input.assetId, ctx.session.user.id, tourNotice)
			// After commit, with the persisted shape (endedAt/timestamps), not the input.
			await runPoiAssignmentDispatchSideEffects({
				row,
				actorId: ctx.session.user.id,
				assetName: asset.name,
				destinationName,
				destination,
			})
			return row
		}),

	// "poser et dépêcher": the map's "Aller ici" (empty-map context menu,
	// no POI under the cursor) and Alt+clic droit gestures. A PC-only door (the map
	// gesture that triggers this always carries an Operation Admin/Éditeur, same as a
	// deliberate coordinate-free dispatch would need) — no self-service field
	// equivalent, unlike `assign`'s own two doors.
	//
	// The actual writes live in `placeTemporaryPoiAndDispatchTx`, run inside one
	// transaction: a failure partway through must leave neither the POI
	// nor any of its dispatches behind. Everything below the transaction — Journal
	// entries, realtime events, the mission-lifecycle status transition, and the
	// fire-and-forget route computation — is the same tail `assign` runs per dispatch,
	// reused rather than reimplemented, deferred until after commit so a rollback can
	// never leak a phantom event onto the channel (same precedent as
	// `createTemporaryAssetForUserTx`'s own callers).
	placeAndDispatch: protectedProcedure
		.input(placeTemporaryPoiAndDispatchInputSchema)
		.output(z.object({ poi: poiSchema, assignments: z.array(poiAssignmentSchema) }))
		.mutation(async ({ ctx, input }) => {
			await requirePoiAssignmentEditScope(ctx.session, input.operationId)

			const result = await db.transaction((tx) => placeTemporaryPoiAndDispatchTx(tx, input))

			// A genuine replay: the first attempt already logged, emitted and triggered
			// route computation for this exact POI and its dispatches — doing any of that
			// again would turn one creation into two events for every team watching, same
			// reasoning as `poi.create`'s and `assign`'s own replay short-circuits.
			if (result.isReplay) {
				return {
					poi: result.poi,
					assignments: result.assignments.map(({ assignment }) => assignment),
				}
			}

			logSystemEvent({
				operationId: result.poi.operationId,
				actorId: ctx.session.user.id,
				code: 'POI_CREATED',
				description: `${result.poi.name} créé.`,
				visibility: 'OPERATION',
				targetType: 'poi',
				targetId: result.poi.id,
				targetLabel: result.poi.name,
			})
			emitPoiCreated(result.poi)

			// Same dispatch-created tail as `assign`'s own poiId/targetAssetId branches,
			// once per Asset dispatched to the freshly placed POI.
			for (const { assignment, assetName, tourNotice } of result.assignments) {
				if (tourNotice) await logTourNotice(assignment.assetId, ctx.session.user.id, tourNotice)
				await runPoiAssignmentDispatchSideEffects({
					row: assignment,
					actorId: ctx.session.user.id,
					assetName,
					destinationName: result.poi.name,
					destination: { lat: result.poi.lat, lon: result.poi.lon },
				})
			}

			return {
				poi: result.poi,
				assignments: result.assignments.map(({ assignment }) => assignment),
			}
		}),

	// Manual recalculation (§5.4) — always appends a new `poi_assignment_routes` row,
	// never touches previous ones. Awaited (unlike the auto-trigger above): this is an
	// explicit user action, the caller expects the fresh result back.
	//
	// Also called automatically from App Terrain's map when the dispatched
	// Asset's own live position deviates from its route, with no user action. The
	// dispatched Asset's own current crew (any member, not an Operation role) can
	// therefore also trigger this — same crew-membership check `acknowledge`/
	// `markArrived` already use — alongside the pre-existing Admin/Editor path for
	// App PC's own manual "Recalculer l'itinéraire" button.
	recalculateRoute: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(poiAssignmentRouteSchema)
		.mutation(async ({ ctx, input }) => {
			const existing = await getPoiAssignmentOrThrow(input.id)

			if (!(await isCurrentCrewOfAsset(ctx.session.user.id, existing.assetId))) {
				await requirePoiAssignmentEditScope(ctx.session, existing.operationId)
			}

			// Resolve the destination's current coordinates from whichever side
			// is set: a POI's fixed lat/lon, or the target Asset's latest known
			// position (re-read fresh here, not the position captured at `assign`
			// time — the whole point of a moving target).
			let destination: { lat: number | null; lon: number | null }
			if (existing.poiId) {
				const [poi] = await db
					.select()
					.from(pointsOfInterest)
					.where(eq(pointsOfInterest.id, existing.poiId))
				if (!poi) throw new TRPCError({ code: 'NOT_FOUND' })
				destination = { lat: poi.lat, lon: poi.lon }
			} else if (existing.targetAssetId) {
				const [targetPosition] = await db
					.select()
					.from(assetPositions)
					.where(eq(assetPositions.assetId, existing.targetAssetId))
				destination = targetPosition
					? { lat: targetPosition.lat, lon: targetPosition.lon }
					: { lat: null, lon: null }
			} else {
				throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
			}

			return computeAndStorePoiAssignmentRoute({
				poiAssignmentId: existing.id,
				operationId: existing.operationId,
				assetId: existing.assetId,
				destination,
			})
		}),

	// Most recent route per active dispatch across the Operation (§5.4) — feeds the App PC
	// map's route-line layer and the assign dialog's status indicator. Rows are append-only
	// per poiAssignmentId (never overwritten), so this reduces to the latest `computedAt`
	// per assignment regardless of its status; ended dispatches are excluded, same
	// active-only filter as `listActive`.
	//
	// Known limitation: if a manual recalculation fails (not_found/unavailable) after an
	// earlier one succeeded, this returns only the failed row — the map stops drawing the
	// previously-good trace instead of keeping it visible alongside the failure notice.
	// Acceptable for this jalon (the failure is still explicitly surfaced, §5.4's "never
	// silently show nothing" requirement), but returning the failed status *and* the
	// last-known-good geometry separately would need two values per assignment instead of
	// one — a candidate follow-up ticket if stale-but-still-useful traces turn out to
	// matter in practice.
	listRoutes: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(poiAssignmentRouteSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const rows = await db
				.select({
					id: poiAssignmentRoutes.id,
					poiAssignmentId: poiAssignmentRoutes.poiAssignmentId,
					status: poiAssignmentRoutes.status,
					geometry: poiAssignmentRoutes.geometry,
					durationSeconds: poiAssignmentRoutes.durationSeconds,
					distanceMeters: poiAssignmentRoutes.distanceMeters,
					steps: poiAssignmentRoutes.steps,
					profile: poiAssignmentRoutes.profile,
					activeZoneIds: poiAssignmentRoutes.activeZoneIds,
					computedAt: poiAssignmentRoutes.computedAt,
					createdAt: poiAssignmentRoutes.createdAt,
				})
				.from(poiAssignmentRoutes)
				.innerJoin(poiAssignments, eq(poiAssignments.id, poiAssignmentRoutes.poiAssignmentId))
				.where(
					and(eq(poiAssignments.operationId, input.operationId), isNull(poiAssignments.endedAt)),
				)
				.orderBy(desc(poiAssignmentRoutes.computedAt))

			const latestByAssignment = new Map<string, (typeof rows)[number]>()
			for (const row of rows) {
				if (!latestByAssignment.has(row.poiAssignmentId)) {
					latestByAssignment.set(row.poiAssignmentId, row)
				}
			}
			return [...latestByAssignment.values()]
		}),

	unassign: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const existing = await getPoiAssignmentOrThrow(input.id)
			await requirePoiAssignmentWriteScope(ctx.session, existing.operationId, existing.assetId)

			// Only a still-active Dépêche is ended: of two close calls (or an
			// arrival racing this), the second changes nothing and logs nothing.
			const ended = await db
				.update(poiAssignments)
				.set({ endedAt: new Date() })
				.where(and(eq(poiAssignments.id, existing.id), isNull(poiAssignments.endedAt)))
				.returning({ id: poiAssignments.id })
			if (ended.length === 0) return

			// Closes a pre-existing gap: unassign emitted neither a
			// realtime event nor a Journal entry before this ticket, on the
			// PC-only door already in production — fixed here for both doors
			// since this mutation is already being touched to open the new
			// self-service one. Uses `resolveDestinationName`, not a raw
			// POI join, so this also works for a target-Asset destination.
			const context = await resolvePoiAssignmentEventContext(existing)
			logPoiAssignmentEvent(
				existing,
				ctx.session.user.id,
				'POI_ASSIGNMENT_UNASSIGNED',
				'désassigné de',
				context,
			)

			// Closing a dispatch (without arrival) frees the Moyen
			// back to `available`. Sticky-guarded: a Moyen manually set
			// `unavailable`/`out_of_service` mid-dispatch keeps that status.
			await applyMissionStatusTransition(existing.operationId, existing.assetId, 'available')

			const [row] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, existing.id))
			if (row) emitPoiAssignmentUnassigned(row)
		}),

	// Active dispatches for a POI, joined to the Asset's name — feeds App PC's assign
	// dialog (which Assets are checked). Gated by `requireOperationMembership`
	// on the POI's own Operation (the input only carries `poiId`, so that has to be
	// resolved first); replaces the "no extra authorization" precedent this used to
	// cite from `assignment.listActive`, which was itself the bug. Naturally
	// excludes target-Asset-only dispatches: those have `poiId: null`, which never
	// equals a real `input.poiId`.
	listForPoi: protectedProcedure
		.input(z.object({ poiId: z.string().uuid() }))
		.output(z.array(poiAssignmentSchema.extend({ assetName: z.string() })))
		.query(async ({ ctx, input }) => {
			const [poi] = await db
				.select({ operationId: pointsOfInterest.operationId })
				.from(pointsOfInterest)
				.where(eq(pointsOfInterest.id, input.poiId))
			if (!poi) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOperationMembership(ctx.session, poi.operationId)

			const rows = await db
				.select({ ...poiAssignmentColumns, assetName: assets.name })
				.from(poiAssignments)
				.innerJoin(assets, eq(assets.id, poiAssignments.assetId))
				.where(and(eq(poiAssignments.poiId, input.poiId), isNull(poiAssignments.endedAt)))
			return rows
		}),

	// Every active dispatch across the Operation, joined to its destination's name —
	// feeds the "this Moyen has an active destination" indicator on the map/sidebar
	// (App PC). Gated by `requireOperationMembership`, replacing the old
	// "no extra authorization" precedent shared with listForPoi/assignment.listActive.
	//
	// `poiId`/`targetAssetId` are mutually exclusive, so exactly one of
	// `poiName`/`targetAssetName` is non-null on any given row. A `leftJoin` (not the
	// previous `innerJoin`) so a target-Asset-only row still comes back — its
	// `poiName` is simply null. The target Asset's name is resolved as a second,
	// separate query (not a self-join on `assets`, already joined once for `assetId`)
	// to keep this a plain two-alias-free query, same "sequential queries over
	// aliasing" style this router already uses elsewhere.
	listActive: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(
			z.array(
				poiAssignmentSchema.extend({
					poiName: z.string().nullable(),
					targetAssetName: z.string().nullable(),
				}),
			),
		)
		.query(async ({ ctx, input }) => {
			await requireOperationMembership(ctx.session, input.operationId)
			const rows = await db
				.select({ ...poiAssignmentColumns, poiName: pointsOfInterest.name })
				.from(poiAssignments)
				.leftJoin(pointsOfInterest, eq(pointsOfInterest.id, poiAssignments.poiId))
				.where(
					and(eq(poiAssignments.operationId, input.operationId), isNull(poiAssignments.endedAt)),
				)

			const targetAssetIds = [
				...new Set(
					rows
						.map((row) => row.targetAssetId)
						.filter((targetAssetId): targetAssetId is string => targetAssetId !== null),
				),
			]
			const targetAssetNameById = new Map<string, string>()
			if (targetAssetIds.length > 0) {
				const targetAssetRows = await db
					.select({ id: assets.id, name: assets.name })
					.from(assets)
					.where(inArray(assets.id, targetAssetIds))
				for (const targetAsset of targetAssetRows) {
					targetAssetNameById.set(targetAsset.id, targetAsset.name)
				}
			}

			return rows.map((row) => ({
				...row,
				poiName: row.poiName ?? null,
				targetAssetName: row.targetAssetId
					? (targetAssetNameById.get(row.targetAssetId) ?? null)
					: null,
			}))
		}),

	// "J'ai vu" (§5.3's accusé de réception, minimal this jalon — arrival signaling is
	// deferred). Authorization: any member of the assigned Asset's current crew, rather than
	// an Operation role — checked via `assignments`, the same table `myCurrent` below
	// resolves the caller's own Asset from.
	acknowledge: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const existing = await getPoiAssignmentOrThrow(input.id)

			if (!(await isCurrentCrewOfAsset(ctx.session.user.id, existing.assetId))) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}

			await db
				.update(poiAssignments)
				.set({ acknowledgedAt: new Date() })
				.where(eq(poiAssignments.id, existing.id))

			const context = await resolvePoiAssignmentEventContext(existing)
			logPoiAssignmentEvent(
				existing,
				ctx.session.user.id,
				'POI_ASSIGNMENT_ACKNOWLEDGED',
				'a vu',
				context,
			)
			// The PC side reflects the "J'ai vu" live (map/Équipes panel) rather
			// than waiting on its poll. Read the row back so the event carries the
			// freshly-set acknowledgedAt, then emit onto the shared bus.
			const [row] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, existing.id))
			if (row) emitPoiAssignmentAcknowledged(row)
		}),

	// "Je suis arrivé", from the button or App Terrain's proximity detection
	// (`detected: true`; absent means the button, older clients included). Same
	// authorization as `acknowledge` above — any member of the Asset's current crew.
	//
	// Arrival also auto-frees the Asset: its status moves to the Operation's
	// `active` default and the dispatch ends (`endedAt`), as a manual `unassign` right
	// after arriving would. Ending it drops it from `listActive`, so the PC loses the
	// "who's on site" view the moment the crew arrives — the requested behavior.
	markArrived: protectedProcedure
		.input(
			z.object({
				id: z.string().uuid(),
				detected: z.boolean().optional(),
				// When the arrival happened, for one sent late by the phone's queue.
				capturedAt: z.coerce.date().optional(),
			}),
		)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const existing = await getPoiAssignmentOrThrow(input.id)

			if (!(await isCurrentCrewOfAsset(ctx.session.user.id, existing.assetId))) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}

			// The shared, idempotent helper `realtime.ts` also reaches.
			await markPoiAssignmentArrived(
				existing.id,
				{ userId: ctx.session.user.id, source: input.detected ? 'detected' : 'manual' },
				arrivalInstant(input.capturedAt, existing.startedAt, new Date()),
			)
		}),

	// The caller's own active POI Assignment (App Terrain's Asset screen) — resolves
	// their own active Assignment first (same lookup `assignment.myCurrent` does) to get
	// their assetId, then that Asset's active dispatch. No extra authorization beyond
	// being logged in: reading your own data. The inner join leaves out a dispatch to
	// another Moyen: `myCurrentTargetAsset` below reads that one.
	myCurrent: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(
			poiAssignmentSchema
				.extend({
					// Made the base schema's `poiId` nullable (a polymorphic
					// destination, POI or target Asset) — this query's own inner
					// join against `pointsOfInterest` (below) only ever returns
					// POI-destined rows, so `poiId` is narrowed back to non-null
					// here, matching what App Terrain's "Moi" tab actually gets.
					poiId: z.string().uuid(),
					poiName: z.string(),
					poiTypeId: z.string().uuid(),
					lat: z.number(),
					lon: z.number(),
					// The destination POI's own address, read-only, same
					// null-means-no-address rule as `poiSchema.address`.
					poiAddress: z.string().nullable(),
				})
				.nullable(),
		)
		.query(async ({ ctx, input }) => {
			const [own] = await db
				.select({ assetId: assignments.assetId })
				.from(assignments)
				.where(
					and(
						eq(assignments.operationId, input.operationId),
						eq(assignments.userId, ctx.session.user.id),
						isNull(assignments.endedAt),
					),
				)
			if (!own) return null

			const [row] = await db
				.select({
					...poiAssignmentColumns,
					poiName: pointsOfInterest.name,
					poiTypeId: pointsOfInterest.poiTypeId,
					lat: pointsOfInterest.lat,
					lon: pointsOfInterest.lon,
					poiAddress: pointsOfInterest.address,
				})
				.from(poiAssignments)
				.innerJoin(pointsOfInterest, eq(pointsOfInterest.id, poiAssignments.poiId))
				.where(and(eq(poiAssignments.assetId, own.assetId), isNull(poiAssignments.endedAt)))
			if (!row || row.lat === null || row.lon === null) return null
			// Widened `poiAssignments.poiId` to nullable at the schema level
			// (polymorphic destination) — this query's own inner join against
			// `pointsOfInterest` above guarantees it's actually set for every row
			// returned here, same narrowing precedent as lat/lon just below.
			if (row.poiId === null) return null
			return { ...row, poiId: row.poiId, lat: row.lat, lon: row.lon }
		}),
	myCurrentTargetAsset: myCurrentTargetAssetProcedure,

	// This router's own dedicated `subscribe` (live created/acknowledged events,
	// position-event-free so the field device never opened the raw firehose)
	// was removed once App Terrain migrated onto `realtime.subscribeField` (the
	// merged field channel) — that channel yields these same two
	// variants (still no per-caller filtering beyond `operationId`, since POI
	// Assignment data carries no authorization boundary of its own within an
	// Operation) alongside every other domain the field needs, over the one
	// connection the merge exists to collapse down to.
})
