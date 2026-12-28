// §5.4: computing and storing one route for a POI Assignment (a Dépêche).
// Split out of `poi-assignment-routing.ts`, which keeps the triggers deciding
// *when* to call this.
//
// Rows are append-only: a `computing` row first, then one final row. This makes sure a
// `computing` row never stays the last word:
// - an error after it (database, ORS, a bug) appends `unavailable` before rethrowing;
// - a final row is dropped when a newer request for the same Dépêche exists, so a slow
//   answer never replaces a more recent one;
// - a `computing` row left behind anyway (the API restarted mid-call) is stale after
//   `COMPUTING_ROUTE_STALE_MS`, and the next trigger recomputes (see
//   `isComputingRouteStale`). Nothing sweeps them at startup.
import {
	and,
	assetPositions,
	assetTypes,
	assets,
	db,
	eq,
	gt,
	isNull,
	ne,
	operations,
	poiAssignmentRoutes,
	poiAssignments,
	pointsOfInterest,
} from '@faufil/db'
import type { RouteResult } from '@faufil/domain'
import { circlePolygon, generateId, haversineDistanceMeters } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { emitPoiAssignmentRouteUpdated } from './realtime-events'
import { routingProvider } from './routing'
import { loadObstacleZones } from './zone-obstacle'

// Longer than any ORS call can take now (10 s deadline, `outbound-fetch.ts`): past this,
// nothing is still working on the row.
export const COMPUTING_ROUTE_STALE_MS = 60_000

// Pure: a `computing` row older than `COMPUTING_ROUTE_STALE_MS` was abandoned.
export function isComputingRouteStale(
	route: { status: string; computedAt: Date },
	now: number,
): boolean {
	return route.status === 'computing' && now - route.computedAt.getTime() > COMPUTING_ROUTE_STALE_MS
}

interface RouteComputationInput {
	poiAssignmentId: string
	operationId: string
	assetId: string
	// The destination's coordinates, resolved by the caller from either the
	// POI or the target Asset's current position; this function itself stays
	// destination-agnostic.
	destination: { lat: number | null; lon: number | null }
}

type RouteRow = typeof poiAssignmentRoutes.$inferSelect

// What every row of one computation shares, read before the `computing` row is written.
async function loadRouteContext({ operationId, assetId, destination }: RouteComputationInput) {
	const [asset] = await db
		.select({ profile: assetTypes.profile })
		.from(assets)
		.innerJoin(assetTypes, eq(assets.assetTypeId, assetTypes.id))
		.where(eq(assets.id, assetId))
	if (!asset) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })

	const activeZones = await loadObstacleZones(operationId)

	// An exclusion circle around each active `dangerous` POI, merged into the
	// same `avoidPolygons` as the interdite Zones above. The radius is a per-Operation
	// setting (0 disables it). The dispatch's own destination POI is skipped: avoiding
	// the point we're routing *to* would leave it unreachable: matched by exact
	// coordinates, which are the very row `destination` was resolved from for a POI
	// dispatch (a targetAsset dispatch shares no coordinates with a POI, so nothing is
	// wrongly dropped there).
	const [operationRow] = await db
		.select({ radius: operations.dangerousPoiAvoidanceRadiusMeters })
		.from(operations)
		.where(eq(operations.id, operationId))
	const avoidanceRadius = operationRow?.radius ?? 0
	const dangerousPoiCircles =
		avoidanceRadius > 0
			? (
					await db
						.select({ lat: pointsOfInterest.lat, lon: pointsOfInterest.lon })
						.from(pointsOfInterest)
						.where(
							and(
								eq(pointsOfInterest.operationId, operationId),
								eq(pointsOfInterest.dangerous, true),
							),
						)
				)
					.filter(
						(poi): poi is { lat: number; lon: number } =>
							poi.lat !== null &&
							poi.lon !== null &&
							!(poi.lat === destination.lat && poi.lon === destination.lon),
					)
					.map((poi) => circlePolygon({ lat: poi.lat, lon: poi.lon }, avoidanceRadius))
			: []

	return {
		profile: asset.profile,
		activeZoneIds: activeZones.map((zone) => zone.id),
		avoidPolygons: [...activeZones.map((zone) => zone.geometry), ...dangerousPoiCircles],
	}
}

// Appends the final row unless a newer `computing` row exists for the same Dépêche, and
// returns it (`undefined` when dropped). One transaction: its `computed_at` is the
// transaction's start, earlier than the check, so a request the check cannot see yet
// always ends with a later row.
async function appendFinalRow(computingRow: RouteRow, result: RouteResult) {
	return db.transaction(async (tx) => {
		const [newer] = await tx
			.select({ id: poiAssignmentRoutes.id })
			.from(poiAssignmentRoutes)
			.where(
				and(
					eq(poiAssignmentRoutes.poiAssignmentId, computingRow.poiAssignmentId),
					eq(poiAssignmentRoutes.status, 'computing'),
					ne(poiAssignmentRoutes.id, computingRow.id),
					// Compared in SQL: a JS `Date` would drop the microseconds.
					gt(
						poiAssignmentRoutes.computedAt,
						tx
							.select({ at: poiAssignmentRoutes.computedAt })
							.from(poiAssignmentRoutes)
							.where(eq(poiAssignmentRoutes.id, computingRow.id)),
					),
				),
			)
			.limit(1)
		if (newer) return undefined
		const [row] = await tx
			.insert(poiAssignmentRoutes)
			.values({
				id: generateId(),
				poiAssignmentId: computingRow.poiAssignmentId,
				status: result.status,
				geometry: result.status === 'ok' ? result.geometry : null,
				durationSeconds: result.status === 'ok' ? result.durationSeconds : null,
				distanceMeters: result.status === 'ok' ? result.distanceMeters : null,
				steps: result.status === 'ok' ? result.steps : null,
				profile: computingRow.profile,
				activeZoneIds: computingRow.activeZoneIds,
			})
			.returning()
		return row
	})
}

// The progress bar's fixed reference distance, captured once: as soon as both
// the Asset's position and the destination are known, whether or not ORS answers. The
// `isNull` guard keeps the first value forever.
async function captureInitialDistance(
	poiAssignmentId: string,
	position: { lat: number; lon: number },
	destination: { lat: number; lon: number },
) {
	await db
		.update(poiAssignments)
		.set({ initialDistanceMeters: haversineDistanceMeters(position, destination) })
		.where(
			and(eq(poiAssignments.id, poiAssignmentId), isNull(poiAssignments.initialDistanceMeters)),
		)
}

// Everything after the `computing` row: the position, the ORS call, the final row.
async function settleRoute(
	computingRow: RouteRow,
	input: RouteComputationInput,
	avoidPolygons: Awaited<ReturnType<typeof loadRouteContext>>['avoidPolygons'],
) {
	const [position] = await db
		.select()
		.from(assetPositions)
		.where(eq(assetPositions.assetId, input.assetId))
	const { lat, lon } = input.destination
	if (!position || lat === null || lon === null) {
		return appendFinalRow(computingRow, { status: 'unavailable' })
	}
	await captureInitialDistance(input.poiAssignmentId, position, { lat, lon })
	const result = await routingProvider.route({
		profile: computingRow.profile,
		from: { lat: position.lat, lon: position.lon },
		to: { lat, lon },
		avoidPolygons,
	})
	return appendFinalRow(computingRow, result)
}

// §5.4: computes a route for a POI Assignment and appends the result to
// `poi_assignment_routes`, never overwriting previous rows. Resolves to `unavailable`
// without ever calling the RoutingProvider when the Asset's current position or the
// destination's coordinates aren't known yet.
//
// Appends a `computing` row (and emits it) before ever calling the
// RoutingProvider, then a second row with the final status once it resolves (and
// emits that too), so callers never emit `poiAssignmentRouteUpdated` themselves.
// Returns the final row, or the `computing` row when a newer request took over.
export async function computeAndStorePoiAssignmentRoute(input: RouteComputationInput) {
	const { poiAssignmentId, operationId } = input
	const { profile, activeZoneIds, avoidPolygons } = await loadRouteContext(input)

	const [computingRow] = await db
		.insert(poiAssignmentRoutes)
		.values({
			id: generateId(),
			poiAssignmentId,
			status: 'computing',
			geometry: null,
			durationSeconds: null,
			distanceMeters: null,
			profile,
			activeZoneIds,
		})
		.returning()
	if (!computingRow) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
	emitPoiAssignmentRouteUpdated(computingRow, operationId)

	let row: RouteRow | undefined
	try {
		row = await settleRoute(computingRow, input, avoidPolygons)
	} catch (error) {
		// Best effort: with the database down this fails too, and the 60 s rule takes over.
		const fallback = await appendFinalRow(computingRow, { status: 'unavailable' }).catch(
			() => undefined,
		)
		if (fallback) emitPoiAssignmentRouteUpdated(fallback, operationId)
		throw error
	}
	if (!row) return computingRow
	emitPoiAssignmentRouteUpdated(row, operationId)
	return row
}
