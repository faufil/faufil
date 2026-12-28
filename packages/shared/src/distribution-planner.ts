import { createHash } from 'node:crypto'

import {
	and,
	assetPositions,
	assetStatusDefinitions,
	assetTypes,
	assets,
	db,
	eq,
	inArray,
	isNull,
	operations,
	or,
	poiAssignments,
	pointsOfInterest,
	tourStops,
} from '@faufil/db'
import type {
	AssetTypeProfile,
	DistributionExcludedReason,
	DistributionProposal,
	DistributionUnassignedReason,
	PoiAssignment,
	TourStop,
	ZoneGeometry,
} from '@faufil/domain'
import { circlePolygon, toOrsProfile } from '@faufil/domain'

import { isOutsideRoutingExtent } from './routing-extent'
import { type MatrixLocation, matrixProvider } from './routing-matrix'
import { type Tx, renumber, stopsOf } from './tour-advance'
import {
	type OrderResult,
	type OrderVehicle,
	type TravelMatrix,
	orderTours,
} from './tour-order-engine'
import { loadObstacleZones } from './zone-obstacle'

// §4, §9 — turns a selection of Moyens and POI into a proposed Répartition:
// one ORS matrix per travel profile, the order engine (`tour-order-engine.ts`), the result
// described against the existing Tournées. `reorderTour` is the only writer here.

type Executor = typeof db | Tx
type PoiRow = typeof pointsOfInterest.$inferSelect

const assetKey = (assetId: string) => `asset:${assetId}`

export interface Vehicle {
	assetId: string
	profile: AssetTypeProfile
	position: { lat: number; lon: number }
	// The active Dépêche, the frozen head of the Tournée.
	head: PoiAssignment | null
	// Its planned POIs, by rank.
	stops: TourStop[]
}

function hasCoordinates(poi: PoiRow | undefined): poi is PoiRow & { lat: number; lon: number } {
	return !!poi && poi.lat !== null && poi.lon !== null
}

// Fingerprint of everything `apply` must find unchanged: the planned stops and the active
// Dépêches of the chosen Moyens, and of whoever holds one of the chosen POIs.
export async function computeStateToken(
	operationId: string,
	assetIds: string[],
	poiIds: string[],
	executor: Executor = db,
): Promise<string> {
	const stopFilter = or(
		inArray(tourStops.assetId, assetIds),
		poiIds.length > 0 ? inArray(tourStops.poiId, poiIds) : undefined,
	)
	const headFilter = or(
		inArray(poiAssignments.assetId, assetIds),
		poiIds.length > 0 ? inArray(poiAssignments.poiId, poiIds) : undefined,
	)
	const [stops, heads] = await Promise.all([
		executor
			.select({
				id: tourStops.id,
				assetId: tourStops.assetId,
				poiId: tourStops.poiId,
				rank: tourStops.rank,
				pinned: tourStops.pinned,
			})
			.from(tourStops)
			.where(and(eq(tourStops.operationId, operationId), stopFilter)),
		executor
			.select({
				id: poiAssignments.id,
				assetId: poiAssignments.assetId,
				poiId: poiAssignments.poiId,
				arrivedAt: poiAssignments.arrivedAt,
			})
			.from(poiAssignments)
			.where(
				and(
					eq(poiAssignments.operationId, operationId),
					isNull(poiAssignments.endedAt),
					headFilter,
				),
			),
	])
	const sortBy = <T extends { id: string }>(rows: T[]) =>
		rows.sort((a, b) => a.id.localeCompare(b.id))
	return createHash('sha256')
		.update(JSON.stringify({ stops: sortBy(stops), heads: sortBy(heads) }))
		.digest('hex')
}

// Zones interdites plus an exclusion circle around each dangerous POI, like the itinerary
// does (`computeAndStorePoiAssignmentRoute`). A dangerous POI that is itself being routed to
// is left out of the circles: avoiding the point we go to would make it unreachable.
export async function loadAvoidPolygons(
	operationId: string,
	routedPoiIds: ReadonlySet<string>,
): Promise<ZoneGeometry[]> {
	const [activeZones, [operation], dangerous] = await Promise.all([
		loadObstacleZones(operationId),
		db
			.select({ radius: operations.dangerousPoiAvoidanceRadiusMeters })
			.from(operations)
			.where(eq(operations.id, operationId)),
		db
			.select()
			.from(pointsOfInterest)
			.where(
				and(eq(pointsOfInterest.operationId, operationId), eq(pointsOfInterest.dangerous, true)),
			),
	])
	const radius = operation?.radius ?? 0
	const circles =
		radius > 0
			? dangerous
					.filter((poi) => hasCoordinates(poi) && !routedPoiIds.has(poi.id))
					.map((poi) => circlePolygon({ lat: poi.lat as number, lon: poi.lon as number }, radius))
			: []
	return [...activeZones.map((zone) => zone.geometry), ...circles]
}

interface OrderRun {
	result: OrderResult
	// Moyens whose profile ORS could not serve: not in `result`.
	unavailable: Set<string>
}

// One matrix per profile, then the engine. `pinnedOf` says which stops stay with the Moyen
// (all of them for a single-Tournée reorder, only the épinglés for a Répartition).
export async function runOrder(params: {
	operationId: string
	vehicles: Vehicle[]
	pinnedOf: (vehicle: Vehicle) => Pick<TourStop, 'poiId'>[]
	freePois: (PoiRow & { lat: number; lon: number })[]
	poiById: ReadonlyMap<string, PoiRow>
	keepOrder?: boolean // The order of `pinnedOf`, summarized as it is
}): Promise<OrderRun> {
	const { vehicles, pinnedOf, freePois, poiById } = params
	const locationFor = (key: string, poi: PoiRow | undefined): MatrixLocation | null =>
		hasCoordinates(poi) ? { key, lat: poi.lat, lon: poi.lon } : null

	const routedPoiIds = new Set<string>(freePois.map((poi) => poi.id))
	const frozenOf = (vehicle: Vehicle) =>
		vehicle.head?.poiId &&
		!vehicle.head.arrivedAt &&
		hasCoordinates(poiById.get(vehicle.head.poiId))
			? [vehicle.head.poiId]
			: []
	for (const vehicle of vehicles) {
		for (const key of frozenOf(vehicle)) routedPoiIds.add(key)
		for (const stop of pinnedOf(vehicle)) routedPoiIds.add(stop.poiId)
	}
	const avoidPolygons = await loadAvoidPolygons(params.operationId, routedPoiIds)

	const profiles = [...new Set(vehicles.map((vehicle) => vehicle.profile))]
	const matrices: Record<string, TravelMatrix> = {}
	const unavailable = new Set<string>()
	await Promise.all(
		profiles.map(async (profile) => {
			const ofProfile = vehicles.filter((vehicle) => vehicle.profile === profile)
			const locations = new Map<string, MatrixLocation>()
			const add = (location: MatrixLocation | null) => {
				if (location) locations.set(location.key, location)
			}
			for (const vehicle of ofProfile) {
				add({ key: assetKey(vehicle.assetId), ...vehicle.position })
				for (const key of frozenOf(vehicle)) add(locationFor(key, poiById.get(key)))
				for (const stop of pinnedOf(vehicle)) add(locationFor(stop.poiId, poiById.get(stop.poiId)))
			}
			for (const poi of freePois) add(locationFor(poi.id, poi))
			const matrix = await matrixProvider.matrix({
				profile,
				locations: [...locations.values()],
				avoidPolygons,
			})
			if (matrix.status !== 'ok') {
				for (const vehicle of ofProfile) unavailable.add(vehicle.assetId)
				return
			}
			matrices[profile] = {
				index: new Map(matrix.keys.map((key, index) => [key, index])),
				durations: matrix.durations,
				distances: matrix.distances,
			}
		}),
	)

	const orderVehicles: OrderVehicle[] = vehicles
		.filter((vehicle) => !unavailable.has(vehicle.assetId))
		.map((vehicle) => ({
			id: vehicle.assetId,
			profile: vehicle.profile,
			startKey: assetKey(vehicle.assetId),
			frozenKeys: frozenOf(vehicle),
			pinnedKeys: pinnedOf(vehicle).map((stop) => stop.poiId),
		}))
	return {
		result: orderTours({
			vehicles: orderVehicles,
			freeKeys: freePois.map((poi) => poi.id),
			matrices,
			keepOrder: params.keepOrder,
		}),
		unavailable,
	}
}

export async function loadVehicleInputs(operationId: string, assetIds: string[]) {
	const [assetRows, positions, heads, stops] = await Promise.all([
		db
			.select({
				id: assets.id,
				profile: assetTypes.profile,
				statusCode: assetStatusDefinitions.code,
				archivedAt: assets.archivedAt,
			})
			.from(assets)
			.innerJoin(assetTypes, eq(assets.assetTypeId, assetTypes.id))
			.innerJoin(assetStatusDefinitions, eq(assets.statusId, assetStatusDefinitions.id))
			.where(and(eq(assets.operationId, operationId), inArray(assets.id, assetIds))),
		db.select().from(assetPositions).where(inArray(assetPositions.assetId, assetIds)),
		db
			.select()
			.from(poiAssignments)
			.where(and(inArray(poiAssignments.assetId, assetIds), isNull(poiAssignments.endedAt))),
		db.select().from(tourStops).where(inArray(tourStops.assetId, assetIds)),
	])
	return { assetRows, positions, heads, stops: stops.sort((a, b) => a.rank - b.rank) }
}

// Why a ticked Moyen stays out of the computation, or null when it takes part.
export function exclusionOf(
	row: Awaited<ReturnType<typeof loadVehicleInputs>>['assetRows'][number],
	position: { lat: number; lon: number } | undefined,
): DistributionExcludedReason | null {
	if (row.archivedAt) return 'not_found'
	if (row.statusCode === 'unavailable') return 'paused'
	if (row.statusCode === 'out_of_service') return 'out_of_service'
	if (!toOrsProfile(row.profile)) return 'no_route_profile'
	if (!position) return 'no_position'
	// ORS would refuse the profile's whole matrix: this Moyen alone is left out.
	if (isOutsideRoutingExtent(position)) return 'outside_coverage'
	return null
}

// « Nouveau routage », étape 2: nothing is written.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pre-existing, the POI admission rules read as one sequence; the Moyen checks already live in exclusionOf
export async function proposeDistribution(params: {
	operationId: string
	assetIds: string[]
	poiIds: string[]
	now?: Date
}): Promise<DistributionProposal> {
	const { operationId } = params
	const assetIds = [...new Set(params.assetIds)]
	const requestedPoiIds = [...new Set(params.poiIds)]
	const now = (params.now ?? new Date()).getTime()
	// Read before the state it fingerprints, so a change made during the computation
	// shows up as a mismatch at `apply` instead of being hidden.
	const stateToken = await computeStateToken(operationId, assetIds, requestedPoiIds)

	const { assetRows, positions, heads, stops } = await loadVehicleInputs(operationId, assetIds)
	const positionOf = new Map(positions.map((position) => [position.assetId, position]))
	const headOf = new Map(heads.map((head) => [head.assetId, head]))

	const excluded: DistributionProposal['excluded'] = []
	const vehicles: Vehicle[] = []
	const found = new Set<string>()
	for (const row of assetRows) {
		found.add(row.id)
		const position = positionOf.get(row.id)
		const reason = exclusionOf(row, position)
		if (reason) excluded.push({ assetId: row.id, reason })
		else if (position) {
			vehicles.push({
				assetId: row.id,
				profile: row.profile,
				position: { lat: position.lat, lon: position.lon },
				head: headOf.get(row.id) ?? null,
				stops: stops.filter((stop) => stop.assetId === row.id),
			})
		}
	}
	for (const id of assetIds) if (!found.has(id)) excluded.push({ assetId: id, reason: 'not_found' })

	// Everything we need to know about the POIs involved: the requested ones, the planned
	// stops of the usable Moyens (put back into play unless pinned), and active heads.
	const involvedPoiIds = new Set<string>(requestedPoiIds)
	for (const vehicle of vehicles) for (const stop of vehicle.stops) involvedPoiIds.add(stop.poiId)
	const poiRows =
		involvedPoiIds.size > 0
			? await db
					.select()
					.from(pointsOfInterest)
					.where(
						and(
							eq(pointsOfInterest.operationId, operationId),
							inArray(pointsOfInterest.id, [...involvedPoiIds]),
						),
					)
			: []
	const poiById = new Map(poiRows.map((poi) => [poi.id, poi]))
	const [dispatchedRows, plannedRows] =
		requestedPoiIds.length > 0
			? await Promise.all([
					db
						.select({ poiId: poiAssignments.poiId })
						.from(poiAssignments)
						.where(
							and(
								eq(poiAssignments.operationId, operationId),
								isNull(poiAssignments.endedAt),
								inArray(poiAssignments.poiId, requestedPoiIds),
							),
						),
					db
						.select({ poiId: tourStops.poiId, assetId: tourStops.assetId })
						.from(tourStops)
						.where(
							and(
								eq(tourStops.operationId, operationId),
								inArray(tourStops.poiId, requestedPoiIds),
							),
						),
				])
			: [[], []]
	const dispatched = new Set(dispatchedRows.map((row) => row.poiId))
	const plannedBy = new Map(plannedRows.map((row) => [row.poiId, row.assetId]))
	const vehicleIds = new Set(vehicles.map((vehicle) => vehicle.assetId))

	const unassigned: DistributionProposal['unassigned'] = []
	const reject = (poiId: string, reason: DistributionUnassignedReason) =>
		unassigned.push({ poiId, reason })
	const freePois: (PoiRow & { lat: number; lon: number })[] = []
	const freeSeen = new Set<string>()
	const admit = (poiId: string) => {
		const poi = poiById.get(poiId)
		if (freeSeen.has(poiId)) return
		freeSeen.add(poiId)
		if (!poi || poi.archivedAt) return reject(poiId, 'not_found')
		if (!hasCoordinates(poi)) return reject(poiId, 'no_position')
		// Outside the extent the ORS instance serves, ORS fails the whole matrix (6010):
		// keep such a POI out of the request and say why.
		if (isOutsideRoutingExtent(poi)) return reject(poiId, 'unreachable')
		freePois.push(poi)
	}
	for (const poiId of requestedPoiIds) {
		const holder = plannedBy.get(poiId)
		if (dispatched.has(poiId)) reject(poiId, 'already_dispatched')
		else if (holder !== undefined && !vehicleIds.has(holder)) reject(poiId, 'planned_elsewhere')
		// A stop of a usable Moyen: pinned ones stay (below), the others are put back into play.
		else if (holder !== undefined) {
			const stop = vehicles
				.find((vehicle) => vehicle.assetId === holder)
				?.stops.find((candidate) => candidate.poiId === poiId)
			if (!stop?.pinned) admit(poiId)
		} else admit(poiId)
	}
	// Planned, unpinned stops of the ticked Moyens go back into play (§11).
	for (const vehicle of vehicles) {
		for (const stop of vehicle.stops) if (!stop.pinned) admit(stop.poiId)
	}

	const pinnedOf = (vehicle: Vehicle) => vehicle.stops.filter((stop) => stop.pinned)
	const { result, unavailable } = await runOrder({
		operationId,
		vehicles,
		pinnedOf,
		freePois,
		poiById,
	})
	for (const assetId of unavailable) excluded.push({ assetId, reason: 'profile_unavailable' })
	for (const entry of result.unassigned) {
		reject(entry.key, entry.reason === 'no_vehicle' ? 'no_asset' : 'unreachable')
	}

	const tours = result.tours.map((tour) => {
		const vehicle = vehicles.find((candidate) => candidate.assetId === tour.vehicleId)
		const before = vehicle?.stops ?? []
		const pinnedPoiIds = new Set(before.filter((stop) => stop.pinned).map((stop) => stop.poiId))
		const stopsOut = tour.stopKeys.map((poiId, index) => {
			const previous = before.findIndex((stop) => stop.poiId === poiId)
			const eta = tour.etaSeconds[index]
			return {
				poiId,
				pinned: pinnedPoiIds.has(poiId),
				eta: eta === null || eta === undefined ? null : new Date(now + eta * 1000),
				change:
					previous === -1
						? ('added' as const)
						: previous === index
							? ('kept' as const)
							: ('moved' as const),
			}
		})
		return {
			assetId: tour.vehicleId,
			headPoiId: vehicle?.head?.poiId ?? null,
			stops: stopsOut,
			removedPoiIds: before
				.map((stop) => stop.poiId)
				.filter((poiId) => !tour.stopKeys.includes(poiId)),
			totalDurationSeconds: tour.totalDurationSeconds,
			totalDistanceMeters: tour.totalDistanceMeters,
		}
	})
	return { tours, unassigned, excluded, stateToken }
}

// A reusable gesture: reorders one Tournée in place, head frozen, every
// stop staying with its Moyen. Unavailable ORS, a Moyen with no position or nothing to
// order leave it as it is. The caller writes the Journal entry (it knows why).
export async function reorderTour(
	assetId: string,
): Promise<{ status: 'reordered' | 'unchanged' | 'unavailable'; assetId: string }> {
	const [asset] = await db.select().from(assets).where(eq(assets.id, assetId))
	if (!asset) return { status: 'unavailable', assetId }
	const inputs = await loadVehicleInputs(asset.operationId, [assetId])
	const row = inputs.assetRows[0]
	const position = inputs.positions[0]
	if (!row || !toOrsProfile(row.profile) || !position || isOutsideRoutingExtent(position)) {
		return { status: 'unavailable', assetId }
	}
	const stopsBefore = inputs.stops
	if (stopsBefore.length < 2) return { status: 'unchanged', assetId }

	const poiRows = await db
		.select()
		.from(pointsOfInterest)
		.where(
			inArray(pointsOfInterest.id, [
				...stopsBefore.map((stop) => stop.poiId),
				...(inputs.heads[0]?.poiId ? [inputs.heads[0].poiId] : []),
			]),
		)
	const vehicle: Vehicle = {
		assetId,
		profile: row.profile,
		position: { lat: position.lat, lon: position.lon },
		head: inputs.heads[0] ?? null,
		stops: stopsBefore,
	}
	const { result, unavailable } = await runOrder({
		operationId: asset.operationId,
		vehicles: [vehicle],
		pinnedOf: (candidate) => candidate.stops,
		freePois: [],
		poiById: new Map(poiRows.map((poi) => [poi.id, poi])),
	})
	const tour = result.tours[0]
	if (unavailable.has(assetId) || !tour) return { status: 'unavailable', assetId }

	const order = tour.stopKeys
	const byPoi = new Map(stopsBefore.map((stop) => [stop.poiId, stop.id]))
	const ids = order.map((poiId) => byPoi.get(poiId)).filter((id): id is string => !!id)
	if (ids.length !== stopsBefore.length) return { status: 'unavailable', assetId }
	if (order.every((poiId, index) => poiId === stopsBefore[index]?.poiId)) {
		return { status: 'unchanged', assetId }
	}
	const written = await db.transaction(async (tx) => {
		// Re-read inside the transaction: a stop added or removed meanwhile means our order
		// is stale, and we leave the Tournée alone rather than drop or resurrect a stop.
		const current = await stopsOf(tx, assetId)
		if (current.length !== ids.length || !current.every((stop) => ids.includes(stop.id))) {
			return false
		}
		await renumber(tx, ids)
		return true
	})
	return { status: written ? 'reordered' : 'unchanged', assetId }
}
