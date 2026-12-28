// The POI Assignment *engine*: route computation/storage, the seven
// recompute/recheck triggers other routers call into, and the mission-lifecycle
// auto status transitions. Split out of `routers/poi-assignment.ts` (which kept
// growing past what a router should carry — business rules, not tRPC plumbing)
// so the rule "when should a Moyen's route be recomputed" has a home independent
// of the 10 tRPC procedures that happen to trigger it. Imported by the router
// itself plus `realtime.ts`, `routers/poi.ts`, `routers/zone.ts` and
// `routers/position.ts`, each of which calls into exactly the triggers relevant
// to what it just changed.
import {
	and,
	assetPositions,
	assetStatusDefinitions,
	assets,
	assignments,
	db,
	desc,
	eq,
	isNull,
	operations,
	poiAssignmentRoutes,
	poiAssignments,
	pointsOfInterest,
} from '@faufil/db'
import type { RouteGeometry, ZoneGeometry } from '@faufil/domain'
import {
	ROUTE_DEVIATION_METERS,
	distanceToRouteGeometryMeters,
	haversineDistanceMeters,
	isMemberLevelOperationRole,
	routeIntersectsPolygon,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { getOperationRole, requireOperationRole } from './authorization'
import {
	computeAndStorePoiAssignmentRoute,
	isComputingRouteStale,
} from './poi-assignment-route-compute'
import { emitAssetUpdated } from './realtime-events'

// How far a target Asset must have moved from the
// destination baked into the last computed route before that route counts as
// stale enough to recompute.
export const TARGET_ASSET_DEVIATION_THRESHOLD_METERS = 250

// How far the *dispatched* Asset itself may stray from its route's
// geometry before the route is recomputed (also where App Terrain stops shrinking the
// time left), and the debounce between two such recomputes for one assignment.
// Values carried over from the former client-only check in `MapScreen.tsx`.
export const DISPATCHED_ASSET_DEVIATION_THRESHOLD_METERS = ROUTE_DEVIATION_METERS
export const DISPATCHED_ASSET_DEVIATION_COOLDOWN_MS = 30_000

// How close the dispatched Asset's recomputed Asset
// Position must be to its active dispatch's destination for the server to consider
// it arrived. Same value and same reasoning as the client-only check this makes
// authoritative (`apps/field/src/lib/geo.ts`'s own `ARRIVAL_PROXIMITY_METERS`,
// cross-referenced back here) — kept as two independent constants rather than one
// shared package (the client copy predates any shared-constant precedent between
// `apps/field` and `packages/shared`), not two numbers that happen to agree today.
export const ARRIVAL_PROXIMITY_METERS = 50

// Last auto-recompute time per poiAssignmentId, purely in-memory (same
// "process-level singleton" precedent as `realtime.ts`'s `mqttClient`): a restart
// just resets the cooldown, which only risks a handful of extra ORS calls right
// after a deploy, never incorrect behavior. A single module-level `Map` — moving
// this file must not spawn a second instance, or the 30s anti-rebound stops
// throttling anything.
export const lastDeviationRecomputeAt = new Map<string, number>()

// Same Admin/Éditeur gate as `poi.ts`'s `resolvePoiCreateDoor`/`requirePoiWriteScope`
// (grilling decision: dispatching an Asset to a POI is authorized like any other POI
// write, not `requireOperationEditScope` — a POI isn't Organization-scoped).
export async function requirePoiAssignmentEditScope(
	session: Parameters<typeof requireOperationRole>[0],
	operationId: string,
) {
	await requireOperationRole(session, operationId, ['ADMIN', 'EDITOR'])
}

// Shared by `resolvePoiAssignmentDoor`/`requirePoiAssignmentWriteScope` below
// (both write scopes) and `acknowledge`/`markArrived` in the router — the
// same "is the caller currently crew of this Asset" check, previously
// duplicated at each call site.
export async function isCurrentCrewOfAsset(userId: string, assetId: string): Promise<boolean> {
	const [crew] = await db
		.select()
		.from(assignments)
		.where(
			and(
				eq(assignments.assetId, assetId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
	return !!crew
}

// `assign`'s second authorization door: Admin/Éditeur can
// always dispatch any Asset (unconditional, as before this ticket); a Membre
// can also self-assign, but only their own current Asset — the same crew-
// membership check `acknowledge`/`markArrived` already use — and only while
// the Operation's `fieldPoiSelfAssignmentEnabled` toggle is on. Returns
// whether the caller came through the self-assign door: only that door
// pre-fills `acknowledgedAt` (see `assign`'s own comment) — asking someone to
// accuse receipt of a dispatch they just made themselves is meaningless.
//
// An Admin/Éditeur assigning their *own* current Asset is a
// self-assignment too, even though their dispatch authority is unconditional
// (unlike Membre's, it was never gated by `fieldPoiSelfAssignmentEnabled`,
// and stays that way here — this only changes which door the same dispatch
// is routed through, not who's allowed to make it).
export async function resolvePoiAssignmentDoor(
	session: Parameters<typeof getOperationRole>[0],
	operationId: string,
	assetId: string,
): Promise<'admin' | 'field'> {
	const role = await getOperationRole(session, operationId)
	if (role === 'ADMIN' || role === 'EDITOR') {
		return (await isCurrentCrewOfAsset(session.user.id, assetId)) ? 'field' : 'admin'
	}
	// ACTEUR takes the same field self-assignment door as MEMBER.
	if (isMemberLevelOperationRole(role)) {
		const [operation] = await db.select().from(operations).where(eq(operations.id, operationId))
		if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
		if (!operation.fieldPoiSelfAssignmentEnabled) throw new TRPCError({ code: 'FORBIDDEN' })
		if (!(await isCurrentCrewOfAsset(session.user.id, assetId))) {
			throw new TRPCError({ code: 'FORBIDDEN' })
		}
		return 'field'
	}
	throw new TRPCError({ code: 'FORBIDDEN' })
}

// `unassign`'s authorization: Admin/Éditeur can always end
// any dispatch (unconditional, as before this ticket); a Membre who's a
// current crew member of the assigned Asset can also end it themselves —
// same crew check as `resolvePoiAssignmentDoor` above, deliberately not
// re-checked against `fieldPoiSelfAssignmentEnabled` (that toggle only gates
// *creating* a new self-assignment; ending one already made doesn't depend
// on the toggle staying on, same "keep what you made even if the door later
// closes" reasoning as the self-assignment write scope). The Membre floor here is
// the stated rule ("Operation Role floor for every door opened
// here: Membre, never Observateur") — deliberately narrower than
// `acknowledge`/`markArrived` in the router, which predate this ADR and
// allow any crew member regardless of Operation Role; this is a *new* door
// this ticket opens, not an extension of those pre-existing ones.
export async function requirePoiAssignmentWriteScope(
	session: Parameters<typeof getOperationRole>[0],
	operationId: string,
	assetId: string,
): Promise<void> {
	const role = await getOperationRole(session, operationId)
	if (role === 'ADMIN' || role === 'EDITOR') return
	// ACTEUR mirrors MEMBER: a current crew member can end their own dispatch.
	if (!isMemberLevelOperationRole(role)) throw new TRPCError({ code: 'FORBIDDEN' })
	if (await isCurrentCrewOfAsset(session.user.id, assetId)) return
	throw new TRPCError({ code: 'FORBIDDEN' })
}

// Pure decision, no I/O: given the last stored route's status and how
// far the target Asset has since drifted from the destination that route was
// actually computed against, is it stale enough to recompute? Extracted from
// `recheckPoiAssignmentsForMovedTarget` below so the rule itself has a seam a
// unit test can hit directly. A `computing` row means a recompute is already
// in flight and is not stale, unless abandoned (older than 60 s); no row
// yet, or a settled row that didn't resolve to `ok`, is always stale; an `ok` row
// is stale only once deviation crosses `TARGET_ASSET_DEVIATION_THRESHOLD_METERS`.
export function isTargetAssetRouteStale(
	lastRouteStatus: 'computing' | 'ok' | 'not_found' | 'unavailable' | undefined,
	deviationMeters: number | null,
	computingAbandoned = false,
): boolean {
	if (lastRouteStatus === 'computing') return computingAbandoned
	if (lastRouteStatus !== 'ok') return true
	return (deviationMeters ?? Number.POSITIVE_INFINITY) > TARGET_ASSET_DEVIATION_THRESHOLD_METERS
}

// Pure decision, no I/O: is the *dispatched* Asset's drift from its
// own route's geometry, combined with the 30s anti-rebound, enough to warrant
// a recompute right now? Extracted from
// `recheckPoiAssignmentForDispatchedAssetDeviation` below for the same reason
// as `isTargetAssetRouteStale` above — a threshold plus a cooldown is a rule
// worth testing on its own, without a real Operation/Asset/route fixture.
export function isDispatchedAssetDeviationDue(
	distanceMeters: number,
	lastRecomputeAt: number | undefined,
	now: number,
): boolean {
	if (distanceMeters <= DISPATCHED_ASSET_DEVIATION_THRESHOLD_METERS) return false
	return (
		lastRecomputeAt === undefined || now - lastRecomputeAt >= DISPATCHED_ASSET_DEVIATION_COOLDOWN_MS
	)
}

// Called from `realtime.ts`'s position recompute pipeline
// whenever an Asset's current position changes, in case that Asset is some active
// POI Assignment's `targetAssetId`. Recomputes the route if either no route has
// ever been stored yet for that assignment, the last one didn't resolve
// (`not_found`/`unavailable` — typically because the target had no known position
// at `assign` time, now that it does), or the target's new position deviated more
// than `TARGET_ASSET_DEVIATION_THRESHOLD_METERS` from the destination the last
// successful route was actually computed against — read off that route's own
// geometry (its final coordinate) rather than a separately-tracked column, since
// that's exactly the position the route was aimed at. Fire-and-forget from the
// caller's point of view (same precedent as `assign`'s own initial computation) —
// never awaited by the position pipeline, an ORS call shouldn't hold up a GPS
// ingest.
export async function recheckPoiAssignmentsForMovedTarget(
	targetAssetId: string,
	position: { lat: number; lon: number },
): Promise<void> {
	const activeAssignments = await db
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.targetAssetId, targetAssetId), isNull(poiAssignments.endedAt)))
	if (activeAssignments.length === 0) return

	for (const assignment of activeAssignments) {
		const [lastRoute] = await db
			.select()
			.from(poiAssignmentRoutes)
			.where(eq(poiAssignmentRoutes.poiAssignmentId, assignment.id))
			.orderBy(desc(poiAssignmentRoutes.computedAt))
			.limit(1)

		const lastDestination =
			lastRoute?.status === 'ok' && lastRoute.geometry
				? lastRoute.geometry.coordinates[lastRoute.geometry.coordinates.length - 1]
				: null
		const deviationMeters = lastDestination
			? haversineDistanceMeters(position, { lat: lastDestination[1], lon: lastDestination[0] })
			: null
		// A `computing` last row means a recompute is already in flight
		// (possibly triggered moments ago by one of the unconditional edit triggers
		// below), so this doesn't pile a second computation on top of it, unless the
		// row was abandoned (older than 60 s).
		const abandoned = lastRoute ? isComputingRouteStale(lastRoute, Date.now()) : false
		if (!isTargetAssetRouteStale(lastRoute?.status, deviationMeters, abandoned)) continue

		await computeAndStorePoiAssignmentRoute({
			poiAssignmentId: assignment.id,
			operationId: assignment.operationId,
			assetId: assignment.assetId,
			destination: position,
		})
	}
}

// Resolves a POI Assignment's destination to its *current*
// coordinates, from whichever side is set: a POI's fixed lat/lon, or the target
// Asset's latest known position (re-read on each call rather than the position captured
// at `assign` time — the whole point of a moving target). Used by
// `recheckPoiAssignmentForDispatchedAssetDeviation` below — deliberately not shared
// with `routers/poi-assignment.ts`'s `recalculateRoute`, whose own near-identical
// resolution throws `NOT_FOUND` on a deleted POI rather than falling back to null
// coordinates; that's an existing, user-facing error path this ticket doesn't touch.
export async function resolveAssignmentDestination(assignment: {
	poiId: string | null
	targetAssetId: string | null
}): Promise<{ lat: number | null; lon: number | null }> {
	if (assignment.poiId) {
		const [poi] = await db
			.select()
			.from(pointsOfInterest)
			.where(eq(pointsOfInterest.id, assignment.poiId))
		return poi ? { lat: poi.lat, lon: poi.lon } : { lat: null, lon: null }
	}
	if (assignment.targetAssetId) {
		const [targetPosition] = await db
			.select()
			.from(assetPositions)
			.where(eq(assetPositions.assetId, assignment.targetAssetId))
		return targetPosition
			? { lat: targetPosition.lat, lon: targetPosition.lon }
			: { lat: null, lon: null }
	}
	return { lat: null, lon: null }
}

// Unconditional, no distance threshold: a POI's coordinates being
// edited is a deliberate, one-shot correction, not GPS noise to filter — unlike
// `recheckPoiAssignmentsForMovedTarget` above, there's no staleness gate to check
// first. Called fire-and-forget from `poi.ts`'s `update`, whenever `lat`/`lon`
// actually changed.
export async function recomputePoiAssignmentsForMovedPoi(poiId: string): Promise<void> {
	const [poi] = await db.select().from(pointsOfInterest).where(eq(pointsOfInterest.id, poiId))
	if (!poi) return

	const activeAssignments = await db
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.poiId, poiId), isNull(poiAssignments.endedAt)))

	for (const assignment of activeAssignments) {
		await computeAndStorePoiAssignmentRoute({
			poiAssignmentId: assignment.id,
			operationId: assignment.operationId,
			assetId: assignment.assetId,
			destination: { lat: poi.lat, lon: poi.lon },
		})
	}
}

// The *obstacle-changed* recompute triggers, structurally the inverse
// of every other trigger in this module: those key off a known-in-advance identity
// ("this assignment's own destination/dispatched Asset moved"), whereas these ask
// "this obstacle just changed — which active routes cross it?", the geometric-
// intersection case. Both fire only in the obstacle-*appears/moves*
// direction: a lifted Zone or an un-flagged/removed dangerous POI needs no active
// recompute — `computeAndStorePoiAssignmentRoute` re-reads only *active* obstacles, so
// the next natural recompute drops it (acceptance criterion 3). Unconditional (a Zone
// drawn, a POI flagged/moved is a deliberate operator edit, not GPS noise, so no
// staleness/cooldown gate), fire-and-forget like the rest.

// Shared core: recompute every active POI Assignment of the Operation for which
// `crosses(routeGeometry, assignment)` says the just-changed obstacle intersects its
// current settled ('ok') route. The predicate also receives the assignment so a caller
// can exclude one (e.g. a dispatch pointed *at* the very POI that just changed).
async function recomputeAssignmentsCrossingObstacle(
	operationId: string,
	crosses: (geometry: RouteGeometry, assignment: { poiId: string | null }) => boolean,
): Promise<void> {
	const activeAssignments = await db
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.operationId, operationId), isNull(poiAssignments.endedAt)))
	if (activeAssignments.length === 0) return

	for (const assignment of activeAssignments) {
		const [lastRoute] = await db
			.select()
			.from(poiAssignmentRoutes)
			.where(eq(poiAssignmentRoutes.poiAssignmentId, assignment.id))
			.orderBy(desc(poiAssignmentRoutes.computedAt))
			.limit(1)
		// Only a settled route carries a geometry to test; a route already `computing`
		// will re-read the new obstacle when it lands, so skip it — same
		// no-double-compute reasoning as `recheckPoiAssignmentsForMovedTarget`.
		if (!lastRoute || lastRoute.status !== 'ok' || !lastRoute.geometry) continue
		if (!crosses(lastRoute.geometry, assignment)) continue

		const destination = await resolveAssignmentDestination(assignment)
		await computeAndStorePoiAssignmentRoute({
			poiAssignmentId: assignment.id,
			operationId: assignment.operationId,
			assetId: assignment.assetId,
			destination,
		})
	}
}

// Zones that just became obstacles: recompute the active POI Assignments crossing one.
export async function recomputeAssignmentsCrossingZones(
	operationId: string,
	zoneGeometries: ZoneGeometry[],
): Promise<void> {
	if (zoneGeometries.length === 0) return
	await recomputeAssignmentsCrossingObstacle(operationId, (geometry) =>
		zoneGeometries.some((zoneGeometry) => routeIntersectsPolygon(geometry, zoneGeometry)),
	)
}

// A POI that became a dangerous obstacle — flagged `dangerous`, or moved while
// dangerous: recompute every active POI Assignment whose route passes within the
// Operation's dangerous-POI avoidance radius of it (i.e. crosses its exclusion
// circle). No-op when the radius is 0 (feature disabled), same guard as
// `computeAndStorePoiAssignmentRoute`'s own circle emission.
export async function recomputeAssignmentsCrossingDangerousPoi(
	operationId: string,
	poi: { id: string; lat: number; lon: number },
): Promise<void> {
	const [operation] = await db
		.select({ radius: operations.dangerousPoiAvoidanceRadiusMeters })
		.from(operations)
		.where(eq(operations.id, operationId))
	const radius = operation?.radius ?? 0
	if (radius <= 0) return
	await recomputeAssignmentsCrossingObstacle(
		operationId,
		(geometry, assignment) =>
			// A dispatch pointed *at* this POI has its own exclusion circle excluded from
			// avoidance, so flagging its destination dangerous never changes its
			// route — skip it rather than fire a pointless recompute (its endpoint always
			// sits within the circle).
			assignment.poiId !== poi.id && distanceToRouteGeometryMeters(geometry, poi) <= radius,
	)
}

// Same unconditional reasoning as above, for a `targetAssetId`
// destination that was manually repositioned (`position.ts`'s `setManualPosition`,
// a map drag) rather than moved under its own tracker: a deliberate placement, not
// GPS noise, so `recheckPoiAssignmentsForMovedTarget`'s 250m staleness gate doesn't
// apply here. Called fire-and-forget from `setManualPosition`.
export async function recomputePoiAssignmentsForManuallyMovedTarget(
	targetAssetId: string,
	position: { lat: number; lon: number },
): Promise<void> {
	const activeAssignments = await db
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.targetAssetId, targetAssetId), isNull(poiAssignments.endedAt)))

	for (const assignment of activeAssignments) {
		await computeAndStorePoiAssignmentRoute({
			poiAssignmentId: assignment.id,
			operationId: assignment.operationId,
			assetId: assignment.assetId,
			destination: position,
		})
	}
}

// The dispatched-side mirror of
// `recomputePoiAssignmentsForManuallyMovedTarget` above: when the Asset that is
// itself the *dispatched* side of an active POI Assignment is manually repositioned
// (`position.ts`'s `setManualPosition`, a map drag), its own route is recomputed
// unconditionally. Same reasoning as the target case and as
// `recomputePoiAssignmentsForMovedPoi` — a manual placement is a deliberate one-shot
// decision, not GPS noise, so neither the 75m deviation threshold nor the 30s cooldown
// of `recheckPoiAssignmentForDispatchedAssetDeviation` (which reacts to real tracker
// drift) applies here. An Asset has 0 or 1 active assignment as the dispatched side
// (the exclusivity `assign` enforces), so this is a single-row lookup, not a loop.
// The `from` position is read fresh from `assetPositions` inside
// `computeAndStorePoiAssignmentRoute` — `setManualPosition` has already upserted the
// new coordinates there before calling this — so, unlike the target case, no position
// argument is threaded through; only the (unchanged) destination is resolved.
// Fire-and-forget from `setManualPosition`, same precedent as every other trigger here.
export async function recomputePoiAssignmentForManuallyMovedDispatchedAsset(
	assetId: string,
): Promise<void> {
	const [assignment] = await db
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.assetId, assetId), isNull(poiAssignments.endedAt)))
	if (!assignment) return

	const destination = await resolveAssignmentDestination(assignment)
	await computeAndStorePoiAssignmentRoute({
		poiAssignmentId: assignment.id,
		operationId: assignment.operationId,
		assetId: assignment.assetId,
		destination,
	})
}

// Called from `realtime.ts`'s position recompute pipeline whenever
// an Asset's own position changes, in case that Asset is itself currently
// *dispatched* somewhere — the mirror image of `recheckPoiAssignmentsForMovedTarget`
// above, which checks the opposite direction (a moving *destination*). An Asset has
// 0 or 1 active destination at a time (same exclusivity `assign` enforces), so this
// is a single-row lookup, not a loop, and it's symmetric across both destination
// kinds (`poiId`/`targetAssetId`) — what's being measured is drift from the
// assignment's own last route geometry, not anything specific to the destination's
// identity. Fire-and-forget from the caller's point of view, same precedent as
// `recheckPoiAssignmentsForMovedTarget`. Supersedes the client-only, `poiId`-only
// deviation check formerly in `apps/field/src/screens/MapScreen.tsx`.
export async function recheckPoiAssignmentForDispatchedAssetDeviation(
	assetId: string,
	position: { lat: number; lon: number },
): Promise<void> {
	const [assignment] = await db
		.select()
		.from(poiAssignments)
		.where(and(eq(poiAssignments.assetId, assetId), isNull(poiAssignments.endedAt)))
	if (!assignment) return

	const [lastRoute] = await db
		.select()
		.from(poiAssignmentRoutes)
		.where(eq(poiAssignmentRoutes.poiAssignmentId, assignment.id))
		.orderBy(desc(poiAssignmentRoutes.computedAt))
		.limit(1)
	// A `computing` row abandoned mid-call: recompute on this move.
	if (lastRoute && isComputingRouteStale(lastRoute, Date.now())) {
		await computeAndStorePoiAssignmentRoute({
			poiAssignmentId: assignment.id,
			operationId: assignment.operationId,
			assetId: assignment.assetId,
			destination: await resolveAssignmentDestination(assignment),
		})
		return
	}
	// Nothing drawable to measure deviation against yet — still computing, or never
	// resolved to a geometry. The edit/movement triggers above are what recompute
	// those cases; this check only ever reacts to drifting off an existing route.
	if (!lastRoute || lastRoute.status !== 'ok' || !lastRoute.geometry) return

	const distanceMeters = distanceToRouteGeometryMeters(lastRoute.geometry, position)
	const now = Date.now()
	if (
		!isDispatchedAssetDeviationDue(distanceMeters, lastDeviationRecomputeAt.get(assignment.id), now)
	) {
		return
	}
	lastDeviationRecomputeAt.set(assignment.id, now)

	const destination = await resolveAssignmentDestination(assignment)
	await computeAndStorePoiAssignmentRoute({
		poiAssignmentId: assignment.id,
		operationId: assignment.operationId,
		assetId: assignment.assetId,
		destination,
	})
}

// The mission-lifecycle auto transitions (dispatch → `en_route`,
// arrival → `active`, closure → `available`) only apply while the Moyen is in one
// of the auto-managed states. The manual off-ramps `unavailable`/`out_of_service`
// are sticky: they suppress these transitions (a residual auto event must never
// overwrite a pause or an out-of-service), so this branches on the current status
// — a genuine state-machine transition, unlike the older unconditional arrival→active
// (a change of nature for the status). A custom status (no `code`) is likewise
// left untouched. Resolved by `code`, not `label`, like every default-status
// lookup; silently skipped if the target default was edited away/deleted.
export const AUTO_MANAGED_STATUS_CODES: ReadonlySet<string> = new Set([
	'available',
	'en_route',
	'active',
])

export async function applyMissionStatusTransition(
	operationId: string,
	assetId: string,
	targetCode: 'available' | 'en_route' | 'active',
): Promise<void> {
	const [current] = await db
		.select({ code: assetStatusDefinitions.code })
		.from(assets)
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(eq(assets.id, assetId))
	if (!current?.code || !AUTO_MANAGED_STATUS_CODES.has(current.code)) return

	const [target] = await db
		.select({ id: assetStatusDefinitions.id })
		.from(assetStatusDefinitions)
		.where(
			and(
				eq(assetStatusDefinitions.operationId, operationId),
				eq(assetStatusDefinitions.code, targetCode),
			),
		)
	if (!target) return

	await db.update(assets).set({ statusId: target.id }).where(eq(assets.id, assetId))
	const [updated] = await db.select().from(assets).where(eq(assets.id, assetId))
	if (updated) emitAssetUpdated(updated)
}
