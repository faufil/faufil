import {
	and,
	asc,
	assetPositionHistory,
	assets,
	db,
	eq,
	gte,
	inArray,
	isNotNull,
	isNull,
	lte,
	or,
	poiAssignmentRoutes,
	poiAssignments,
	pointsOfInterest,
} from '@faufil/db'
import {
	TRIP_STOP_POI_RADIUS_METERS,
	type Trip,
	type TripPoint,
	haversineDistanceMeters,
	splitTrips,
} from '@faufil/domain'

import { resolveAssetPauseIntervals } from './position-report'

// The reads behind `assetSheet` (routers/asset-sheet.ts): a Moyen's
// Trace, Dépêches and Pauses over a window, cut into Trajets by `splitTrips`.

// A Trajet belongs to the day it starts: a window is read this much wider on each side so
// a Trajet crossing a bound is seen whole, or not at all.
export const TRIP_READ_MARGIN_MS = 6 * 60 * 60 * 1000
// Guard rail on the readings of one read (~36 h of a phone reporting every 3 s). Above
// it the OLDEST rows are kept and the answer says `truncated`, like `position.listHistory`.
export const TRIP_READ_ROW_CAP = 50_000

export interface TripDispatchRow {
	id: string
	startedAt: Date
	arrivedAt: Date | null
	endedAt: Date | null
	poiId: string | null
	poiName: string | null
	targetAssetId: string | null
	targetAssetName: string | null
}

export interface PlannedRoute {
	distanceMeters: number | null
	durationSeconds: number | null
	coordinates: Array<[number, number]>
}

export interface TripRead {
	points: TripPoint[]
	trips: Trip[]
	dispatches: Map<string, TripDispatchRow>
	truncated: boolean
}

async function loadPoints(params: {
	operationId: string
	assetId: string
	from: Date
	to: Date
}): Promise<{ points: TripPoint[]; truncated: boolean }> {
	// Bounded on `capturedAt`, never `computedAt`. Served by
	// `asset_position_history_operation_asset_captured_idx`.
	const rows = await db
		.select({
			capturedAt: assetPositionHistory.capturedAt,
			lat: assetPositionHistory.lat,
			lon: assetPositionHistory.lon,
		})
		.from(assetPositionHistory)
		.where(
			and(
				eq(assetPositionHistory.operationId, params.operationId),
				eq(assetPositionHistory.assetId, params.assetId),
				gte(assetPositionHistory.capturedAt, params.from),
				lte(assetPositionHistory.capturedAt, params.to),
			),
		)
		.orderBy(asc(assetPositionHistory.capturedAt), asc(assetPositionHistory.id))
		.limit(TRIP_READ_ROW_CAP + 1)
	const truncated = rows.length > TRIP_READ_ROW_CAP
	return { points: truncated ? rows.slice(0, TRIP_READ_ROW_CAP) : rows, truncated }
}

// Every Dépêche of the Moyen open at some point of [from, to]. A deleted POI took its
// Dépêches with it (cascade): their Trajet is read as undispatched.
async function loadDispatches(params: {
	operationId: string
	assetId: string
	from: Date
	to: Date
}): Promise<TripDispatchRow[]> {
	const rows = await db
		.select({
			id: poiAssignments.id,
			startedAt: poiAssignments.startedAt,
			arrivedAt: poiAssignments.arrivedAt,
			endedAt: poiAssignments.endedAt,
			poiId: poiAssignments.poiId,
			poiName: pointsOfInterest.name,
			targetAssetId: poiAssignments.targetAssetId,
		})
		.from(poiAssignments)
		.leftJoin(pointsOfInterest, eq(pointsOfInterest.id, poiAssignments.poiId))
		.where(
			and(
				eq(poiAssignments.operationId, params.operationId),
				eq(poiAssignments.assetId, params.assetId),
				lte(poiAssignments.startedAt, params.to),
				or(
					gte(poiAssignments.arrivedAt, params.from),
					gte(poiAssignments.endedAt, params.from),
					and(isNull(poiAssignments.arrivedAt), isNull(poiAssignments.endedAt)),
				),
			),
		)
		.orderBy(asc(poiAssignments.startedAt))

	const targetIds = rows.flatMap((row) => (row.targetAssetId ? [row.targetAssetId] : []))
	const targets =
		targetIds.length === 0
			? []
			: await db
					.select({ id: assets.id, name: assets.name })
					.from(assets)
					.where(inArray(assets.id, targetIds))
	const targetNames = new Map(targets.map((target) => [target.id, target.name]))
	return rows.map((row) => ({
		...row,
		targetAssetName: row.targetAssetId ? (targetNames.get(row.targetAssetId) ?? null) : null,
	}))
}

function closedAt(dispatch: TripDispatchRow): Date | null {
	return dispatch.arrivedAt ?? dispatch.endedAt
}

// The Trajets of one Moyen whose readings fall in [from, to], read wider where a Dépêche
// runs past `to` so its Trajet is whole.
export async function readTrips(params: {
	operationId: string
	assetId: string
	from: Date
	to: Date
	now: Date
}): Promise<TripRead> {
	const [dispatchRows, pauses] = await Promise.all([
		loadDispatches(params),
		resolveAssetPauseIntervals(params.assetId),
	])
	const readTo = dispatchRows.reduce(
		(latest, dispatch) => Math.max(latest, (closedAt(dispatch) ?? params.now).getTime()),
		params.to.getTime(),
	)
	const { points, truncated } = await loadPoints({
		...params,
		to: new Date(Math.min(readTo, params.now.getTime())),
	})
	const trips = splitTrips({ points, dispatches: dispatchRows, pauses, now: params.now })
	return {
		points,
		trips,
		dispatches: new Map(dispatchRows.map((dispatch) => [dispatch.id, dispatch])),
		truncated,
	}
}

// The first `ok` itinerary of each Dépêche: the plan the crew left with.
export async function loadPlannedRoutes(dispatchIds: string[]): Promise<Map<string, PlannedRoute>> {
	if (dispatchIds.length === 0) return new Map()
	const rows = await db
		.select({
			poiAssignmentId: poiAssignmentRoutes.poiAssignmentId,
			distanceMeters: poiAssignmentRoutes.distanceMeters,
			durationSeconds: poiAssignmentRoutes.durationSeconds,
			geometry: poiAssignmentRoutes.geometry,
		})
		.from(poiAssignmentRoutes)
		.where(
			and(
				inArray(poiAssignmentRoutes.poiAssignmentId, dispatchIds),
				eq(poiAssignmentRoutes.status, 'ok'),
			),
		)
		.orderBy(asc(poiAssignmentRoutes.computedAt))
	const routes = new Map<string, PlannedRoute>()
	for (const row of rows) {
		if (routes.has(row.poiAssignmentId)) continue
		routes.set(row.poiAssignmentId, {
			distanceMeters: row.distanceMeters,
			durationSeconds: row.durationSeconds,
			coordinates: (row.geometry?.coordinates ?? []) as Array<[number, number]>,
		})
	}
	return routes
}

export interface NamedPoi {
	id: string
	name: string
	lat: number
	lon: number
}

export async function loadOperationPois(operationId: string): Promise<NamedPoi[]> {
	const rows = await db
		.select({
			id: pointsOfInterest.id,
			name: pointsOfInterest.name,
			lat: pointsOfInterest.lat,
			lon: pointsOfInterest.lon,
		})
		.from(pointsOfInterest)
		.where(
			and(
				eq(pointsOfInterest.operationId, operationId),
				isNotNull(pointsOfInterest.lat),
				isNotNull(pointsOfInterest.lon),
			),
		)
	return rows.flatMap((row) =>
		row.lat === null || row.lon === null ? [] : [{ ...row, lat: row.lat, lon: row.lon }],
	)
}

// The closest POI within TRIP_STOP_POI_RADIUS_METERS of a stop, if any.
export function poiNear(
	pois: ReadonlyArray<NamedPoi>,
	at: { lat: number; lon: number },
): { id: string; name: string } | null {
	let best: { poi: NamedPoi; distance: number } | null = null
	for (const poi of pois) {
		const distance = haversineDistanceMeters(poi, at)
		if (distance < TRIP_STOP_POI_RADIUS_METERS && (!best || distance < best.distance)) {
			best = { poi, distance }
		}
	}
	return best ? { id: best.poi.id, name: best.poi.name } : null
}
