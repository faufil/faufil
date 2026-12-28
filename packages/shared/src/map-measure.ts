// The measuring tools' server side. Reads only: nothing is written, logged
// or sent. The positions are the server's own (`asset_positions`): the app names Moyens,
// never their coordinates.
import { createHash } from 'node:crypto'

import {
	and,
	asc,
	assetPositions,
	assetTypes,
	assets,
	db,
	eq,
	inArray,
	isNull,
	pointsOfInterest,
} from '@faufil/db'
import {
	type AssetTypeProfile,
	MAP_MEASURE_MAX_ASSETS,
	MAP_MEASURE_ROUTED_PAGE,
	type MapMeasureRouteResult,
	type MapMeasureRow,
	type MapMeasureTarget,
	type MapMeasureTowardTarget,
	type MapMeasureTravelTimesInput,
	type MapMeasureTravelTimesResult,
	type MapMeasureTrip,
	type RouteResult,
	type ZoneGeometry,
	profileOfMapMeasureMode,
	serverConfig,
	toOrsProfile,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { loadAvoidPolygons } from './distribution-planner'
import { SUPERSEDED, createLatestQueue, createProximityCache } from './map-measure-cache'
import { REQUEST_TIMEOUT_MS } from './outbound-fetch'
import { createLimiter } from './reachable-area'
import { routingProvider } from './routing'
import {
	type MatrixLocation,
	type MatrixProvider,
	ORS_MATRIX_MAX_ROUTES,
	OrsMatrixProvider,
	unavailableMatrixProvider,
} from './routing-matrix'
import { routeViaProvider } from './routing-via'

// A measurement waits 10 s per block, not the Répartition's 30 s. A slow block shows
// as a missing value, never as an error.
const orsBaseUrl = serverConfig().ors.baseUrl
export const measureMatrixProvider: MatrixProvider = orsBaseUrl
	? new OrsMatrixProvider(orsBaseUrl, undefined, ORS_MATRIX_MAX_ROUTES, REQUEST_TIMEOUT_MS)
	: unavailableMatrixProvider

// Travel times are recomputed at most every 30 s up to 30 Moyens, every 60 s beyond.
export function travelTimesTtlMs(assetCount: number): number {
	return assetCount <= 30 ? 30_000 : 60_000
}

// Itineraries toward a target in flight at once, out of the 20 of a page.
const MAX_CONCURRENT_DIRECTIONS = 4

type ProfileMatrix =
	| {
			status: 'ok'
			durations: (number | null)[][]
			distances: (number | null)[][]
			avoidIgnored: boolean
	  }
	| { status: 'unavailable' }

interface Avoid {
	polygons: ZoneGeometry[]
	key: string
}

export interface PlacedAsset {
	assetId: string
	profile: AssetTypeProfile
	lat: number
	lon: number
	positionAt: Date
}

const matrixCache = createProximityCache<ProfileMatrix>()
const routeCache = createProximityCache<RouteResult>()
const limitDirections = createLimiter(MAX_CONCURRENT_DIRECTIONS)
const queue = createLatestQueue()

export function clearMapMeasureCaches() {
	matrixCache.clear()
	routeCache.clear()
}

export async function loadAvoid(operationId: string, targetPoiIds: ReadonlySet<string>) {
	const polygons = await loadAvoidPolygons(operationId, targetPoiIds)
	const key = createHash('sha1').update(JSON.stringify(polygons)).digest('hex')
	return { polygons, key }
}

// The Moyens of the Operation (or those named), with a position. A Moyen named but not in
// the Operation is refused; one without a position is left out.
export async function loadPlacedAssets(operationId: string, assetIds?: string[]) {
	const rows = await db
		.select({
			assetId: assets.id,
			profile: assetTypes.profile,
			lat: assetPositions.lat,
			lon: assetPositions.lon,
			positionAt: assetPositions.lastCapturedAt,
		})
		.from(assets)
		.innerJoin(assetTypes, eq(assetTypes.id, assets.assetTypeId))
		.leftJoin(assetPositions, eq(assetPositions.assetId, assets.id))
		.where(
			and(
				eq(assets.operationId, operationId),
				isNull(assets.archivedAt),
				assetIds ? inArray(assets.id, assetIds) : undefined,
			),
		)
		.orderBy(asc(assets.position), asc(assets.id))
	if (assetIds && rows.length !== new Set(assetIds).size) throw new TRPCError({ code: 'NOT_FOUND' })
	return rows.flatMap(({ lat, lon, positionAt, ...row }) =>
		lat !== null && lon !== null && positionAt !== null ? [{ ...row, lat, lon, positionAt }] : [],
	)
}

// Indices of the Moyens of each profile ORS can route. Aerial and nautical are left out.
function groupByProfile(placed: PlacedAsset[]): Map<AssetTypeProfile, number[]> {
	const groups = new Map<AssetTypeProfile, number[]>()
	for (const [index, asset] of placed.entries()) {
		if (!toOrsProfile(asset.profile)) continue
		groups.set(asset.profile, [...(groups.get(asset.profile) ?? []), index])
	}
	return groups
}

function profileMatrix(
	profile: AssetTypeProfile,
	locations: MatrixLocation[],
	sources: number[],
	destinations: number[],
	avoid: Avoid,
): Promise<ProfileMatrix> {
	const key = [
		'matrix',
		profile,
		...[locations.map((l) => l.key), sources, destinations],
		avoid.key,
	]
	return matrixCache.get(
		key.join('|'),
		locations,
		travelTimesTtlMs(locations.length),
		async () => {
			const query = { profile, locations, sources, destinations }
			const first = await measureMatrixProvider.matrix({ ...query, avoidPolygons: avoid.polygons })
			if (first.status === 'ok') return { ...first, avoidIgnored: false }
			if (!first.unreachablePoint || avoid.polygons.length === 0) return { status: 'unavailable' }
			// With zones to avoid, ORS can lose one point (6099) and fail the whole matrix
			// though every point passes without. The values come without zones, and say so.
			const second = await measureMatrixProvider.matrix({ ...query, avoidPolygons: [] })
			return second.status === 'ok' ? { ...second, avoidIgnored: true } : { status: 'unavailable' }
		},
		(matrix) => matrix.status === 'ok',
	)
}

function tripAt(
	matrix: Extract<ProfileMatrix, { status: 'ok' }>,
	row: number,
	column: number,
): MapMeasureTrip | null {
	const durationSeconds = matrix.durations[row]?.[column] ?? null
	const distanceMeters = matrix.distances[row]?.[column] ?? null
	return durationSeconds === null || distanceMeters === null
		? null
		: { durationSeconds, distanceMeters }
}

const locationOf = (asset: PlacedAsset): MatrixLocation => ({
	key: asset.assetId,
	lat: asset.lat,
	lon: asset.lon,
})

// Without a target: one matrix per profile, its Moyens in rows and every Moyen in columns.
// The profiles go one after the other, like the blocks of one matrix.
async function travelTimesTable(operationId: string, placed: PlacedAsset[]) {
	const avoid = await loadAvoid(operationId, new Set())
	const locations = placed.map(locationOf)
	const all = placed.map((_, index) => index)
	const rows: MapMeasureRow[] = placed.map(() => ({ status: 'no_profile' }))
	for (const [profile, sources] of groupByProfile(placed)) {
		const matrix = await profileMatrix(profile, locations, sources, all, avoid)
		for (const source of sources) {
			rows[source] =
				matrix.status === 'ok'
					? {
							status: 'ok',
							slopeIgnored: profile === 'pedestrian',
							avoidIgnored: matrix.avoidIgnored,
							trips: all.map((column) => tripAt(matrix, source, column)),
						}
					: { status: 'unavailable' }
		}
	}
	const placedAssets = placed.map(({ assetId, positionAt }) => ({ assetId, positionAt }))
	return { status: 'matrix' as const, assets: placedAssets, rows }
}

interface ResolvedTarget {
	lat: number
	lon: number
	assetId?: string
	poiIds: Set<string> // the POI aimed at is not avoided
}

async function resolveTarget(
	operationId: string,
	target: MapMeasureTarget,
): Promise<ResolvedTarget> {
	if (target.kind === 'point') return { lat: target.lat, lon: target.lon, poiIds: new Set() }
	const [row] =
		target.kind === 'poi'
			? await db
					.select({ lat: pointsOfInterest.lat, lon: pointsOfInterest.lon })
					.from(pointsOfInterest)
					.where(
						and(
							eq(pointsOfInterest.id, target.poiId),
							eq(pointsOfInterest.operationId, operationId),
							isNull(pointsOfInterest.archivedAt),
						),
					)
			: await db
					.select({ lat: assetPositions.lat, lon: assetPositions.lon })
					.from(assetPositions)
					.innerJoin(assets, eq(assets.id, assetPositions.assetId))
					.where(
						and(
							eq(assets.id, target.assetId),
							eq(assets.operationId, operationId),
							isNull(assets.archivedAt),
						),
					)
	if (!row || row.lat === null || row.lon === null) throw new TRPCError({ code: 'NOT_FOUND' })
	return target.kind === 'poi'
		? { lat: row.lat, lon: row.lon, poiIds: new Set([target.poiId]) }
		: { lat: row.lat, lon: row.lon, assetId: target.assetId, poiIds: new Set() }
}

// Reachable first, fastest first; then no path, then not computed, then not routable.
function rankOf(entry: MapMeasureTowardTarget): number {
	if (entry.status === 'ok') return entry.trip ? 0 : 1
	return entry.status === 'unavailable' ? 2 : 3
}

function byTowardTarget(a: MapMeasureTowardTarget, b: MapMeasureTowardTarget): number {
	const rank = rankOf(a) - rankOf(b)
	if (rank !== 0 || a.status !== 'ok' || b.status !== 'ok') return rank
	return (a.trip?.durationSeconds ?? 0) - (b.trip?.durationSeconds ?? 0)
}

// The same ORS call a Dépêche makes (`computeAndStorePoiAssignmentRoute`), slope included.
async function routedToward(
	entry: MapMeasureTowardTarget,
	asset: PlacedAsset,
	target: ResolvedTarget,
	avoid: Avoid,
): Promise<MapMeasureTowardTarget> {
	if (entry.status !== 'ok' || !entry.trip) return entry
	const from = { lat: asset.lat, lon: asset.lon }
	const to = { lat: target.lat, lon: target.lon }
	const query = { profile: asset.profile, from, to, avoidPolygons: avoid.polygons }
	const result = await routeCache.get(
		['route', asset.profile, asset.assetId, avoid.key].join('|'),
		[from, to],
		travelTimesTtlMs(1),
		() => limitDirections(() => routingProvider.route(query)),
		(route) => route.status === 'ok',
	)
	if (result.status !== 'ok' || result.durationSeconds === null || result.distanceMeters === null) {
		return entry // the matrix's value stays
	}
	const trip = { durationSeconds: result.durationSeconds, distanceMeters: result.distanceMeters }
	return { ...entry, trip, geometry: result.geometry, slopeIgnored: false, avoidIgnored: false }
}

// With a target: the matrix ranks every Moyen, then the Moyens of the page get their
// itinerary, and the page is ranked again by those times.
async function travelTimesToward(
	operationId: string,
	placed: PlacedAsset[],
	target: ResolvedTarget,
	cursor: number,
) {
	const avoid = await loadAvoid(operationId, target.poiIds)
	const locations = [...placed.map(locationOf), { key: 'target', lat: target.lat, lon: target.lon }]
	const targetIndex = placed.length
	const entries: MapMeasureTowardTarget[] = placed.map(({ assetId, positionAt }) => ({
		assetId,
		positionAt,
		status: 'no_profile',
	}))
	for (const [profile, sources] of groupByProfile(placed)) {
		const matrix = await profileMatrix(profile, locations, sources, [targetIndex], avoid)
		for (const source of sources) {
			const { assetId, positionAt } = placed[source] as PlacedAsset
			entries[source] =
				matrix.status === 'ok'
					? {
							assetId,
							positionAt,
							status: 'ok',
							trip: tripAt(matrix, source, targetIndex),
							geometry: null,
							slopeIgnored: profile === 'pedestrian',
							avoidIgnored: matrix.avoidIgnored,
						}
					: { assetId, positionAt, status: 'unavailable' }
		}
	}
	const assetById = new Map(placed.map((asset) => [asset.assetId, asset]))
	const ranked = [...entries].sort(byTowardTarget)
	const page = ranked.slice(cursor, cursor + MAP_MEASURE_ROUTED_PAGE)
	const routed = await Promise.all(
		page.map((entry) =>
			routedToward(entry, assetById.get(entry.assetId) as PlacedAsset, target, avoid),
		),
	)
	const next = cursor + MAP_MEASURE_ROUTED_PAGE
	return {
		status: 'target' as const,
		assets: routed.sort(byTowardTarget),
		nextCursor: next < ranked.length ? next : null,
	}
}

async function computeTravelTimes(
	input: MapMeasureTravelTimesInput,
): Promise<MapMeasureTravelTimesResult> {
	const target = input.target ? await resolveTarget(input.operationId, input.target) : null
	const placed = (await loadPlacedAssets(input.operationId, input.assetIds)).filter(
		(asset) => asset.assetId !== target?.assetId,
	)
	if (placed.length > MAP_MEASURE_MAX_ASSETS) {
		return { status: 'too_many_assets', limit: MAP_MEASURE_MAX_ASSETS }
	}
	return target
		? travelTimesToward(input.operationId, placed, target, input.cursor ?? 0)
		: travelTimesTable(input.operationId, placed)
}

// One computation at a time per Operation; a person's newer request replaces their older
// one still waiting.
export async function measureTravelTimes(
	input: MapMeasureTravelTimesInput,
	personId: string,
): Promise<MapMeasureTravelTimesResult> {
	const result = await queue(input.operationId, personId, () => computeTravelTimes(input))
	return result === SUPERSEDED ? { status: 'superseded' } : result
}

// Distance tab: an itinerary through the points, one leg per pair, slope included on foot.
export async function measureRoute(input: {
	operationId: string
	mode: 'foot' | 'car'
	points: { lat: number; lon: number }[]
}): Promise<MapMeasureRouteResult> {
	const avoidPolygons = await loadAvoidPolygons(input.operationId, new Set())
	const profile = profileOfMapMeasureMode(input.mode)
	const result = await routeViaProvider.routeVia({ profile, points: input.points, avoidPolygons })
	if (result.status !== 'ok') return result
	return {
		status: 'ok',
		legs: result.legs.map(({ geometry, durationSeconds, distanceMeters }) => ({
			geometry,
			durationSeconds,
			distanceMeters,
		})),
	}
}
