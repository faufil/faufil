// « Passer seul au POI suivant »: when the Operation allows it, the server
// moves a Moyen on to its next planned POI once it leaves the POI it reached. Leaving means:
// the Moyen's last Dépêche ended with an arrival, someone came within 50 m of that POI, then
// every place of the crew is more than 75 m away on two readings in a row (`crew-departure.ts`).
// The 25 m between the two keeps a trembling GPS from faking a departure.
//
// Stateless: the departure is read off the crew's own readings (`positions`), in capture order,
// so a batch sent after a dead zone or two recomputes landing out of order see the same
// departure. That departure serves once: the passage it starts is a new Dépêche, after which
// the left one is no longer the last. Only a reading of the batch being processed can complete
// it: a departure the option or a planned POI missed is never replayed later.
import {
	assetStatusDefinitions,
	assets,
	db,
	desc,
	eq,
	operations,
	poiAssignments,
	pointsOfInterest,
} from '@faufil/db'
import { haversineDistanceMeters } from '@faufil/domain'

import type { CapturedPoint } from './arrival-point'
import {
	DEPARTURE_DISTANCE_METERS,
	findCrewDeparture,
	loadDepartureContributors,
} from './crew-departure'
import type { JudgedPoint } from './judged-point'
import { checkPoiAssignmentArrivalOnRecompute } from './poi-assignment-arrival'
import { runPoiAssignmentDispatchSideEffects } from './routers/poi-assignment'
import { type Tx, advanceTour, logTourGesture } from './tour-advance'

// A single trail, as one contributor's readings: the rule for a crew of one.
export function findDeparture<P extends CapturedPoint>(
	points: ReadonlyArray<P>,
	poi: { lat: number; lon: number },
	dispatch: { startedAt: Date; arrivedAt: Date },
): CapturedPoint | undefined {
	const readings = points.map((p) => ({ ...p, accuracy: 0, heading: null, speed: null }))
	return findCrewDeparture([{ key: 'trail', readings }], poi, dispatch)?.reading
}

type Db = typeof db | Tx

// The Moyen, if its Operation lets it move on alone and nothing holds it (Pause, Hors
// service, closed Operation). Read again under the lock by `advanceTour`.
async function eligibleAsset(tx: Db, assetId: string) {
	const [row] = await tx
		.select({
			name: assets.name,
			operationId: assets.operationId,
			enabled: operations.tourAutoAdvanceEnabled,
			operationStatus: operations.status,
			statusCode: assetStatusDefinitions.code,
		})
		.from(assets)
		.innerJoin(operations, eq(operations.id, assets.operationId))
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(eq(assets.id, assetId))
	if (!row?.enabled || row.operationStatus === 'CLOSED') return undefined
	if (row.statusCode === 'unavailable' || row.statusCode === 'out_of_service') return undefined
	return row
}

// The Moyen's last Dépêche, if it ended with an arrival at a POI.
async function arrivedLastDispatch(assetId: string) {
	const [last] = await db
		.select()
		.from(poiAssignments)
		.where(eq(poiAssignments.assetId, assetId))
		.orderBy(desc(poiAssignments.createdAt))
		.limit(1)
	if (!last?.arrivedAt || !last.endedAt || !last.poiId) return undefined
	const [poi] = await db
		.select({ name: pointsOfInterest.name, lat: pointsOfInterest.lat, lon: pointsOfInterest.lon })
		.from(pointsOfInterest)
		.where(eq(pointsOfInterest.id, last.poiId))
	if (!poi || poi.lat === null || poi.lon === null) return undefined
	return {
		dispatch: { id: last.id, startedAt: last.startedAt, arrivedAt: last.arrivedAt },
		poi: { name: poi.name, lat: poi.lat, lon: poi.lon },
	}
}

// Called after every position recompute, once arrivals are settled. Returns whether the
// Moyen moved on, so the caller can look for an arrival at the new destination in the same
// batch. `actor.userId` is the crew member whose reading triggered it, null for a Tracker.
export async function checkTourDepartureOnRecompute(
	assetId: string,
	points: ReadonlyArray<JudgedPoint>,
	actor: { userId: string | null },
): Promise<boolean> {
	const asset = await eligibleAsset(db, assetId)
	if (!asset) return false
	const left = await arrivedLastDispatch(assetId)
	if (!left) return false
	// No reading of this batch is far from the POI since the arrival: nothing to read.
	const arrivedAt = left.dispatch.arrivedAt
	const farNow = ({ reading, ...point }: JudgedPoint) =>
		point.capturedAt >= arrivedAt &&
		haversineDistanceMeters(reading ?? point, left.poi) > DEPARTURE_DISTANCE_METERS
	if (!points.some(farNow)) return false

	const crew = await loadDepartureContributors(asset.operationId, assetId, left.dispatch.startedAt)
	const at = findCrewDeparture(crew, left.poi, left.dispatch)?.reading.capturedAt
	if (!at || !points.some((point) => point.capturedAt.getTime() === at.getTime())) return false
	const departure = { capturedAt: at }

	const result = await advanceTour({
		assetId,
		operationId: asset.operationId,
		acknowledged: false,
		startedAt: departure.capturedAt,
		departure: {
			leftDispatchId: left.dispatch.id,
			at: departure.capturedAt,
			stillAllowed: async (tx) => (await eligibleAsset(tx, assetId)) !== undefined,
		},
	})
	if (result.kind !== 'promoted') return false

	// A detected fact, like an arrival: the whole crew hears of the new
	// destination, the reading's own author included.
	await runPoiAssignmentDispatchSideEffects({
		row: result.row,
		actorId: actor.userId,
		notifyAuthor: true,
		autoAdvance: true,
		assetName: asset.name,
		destinationName: result.poi.name,
		destination: { lat: result.poi.lat, lon: result.poi.lon },
	})
	logTourGesture({
		operationId: asset.operationId,
		actorId: actor.userId,
		assetId,
		assetName: asset.name,
		description: `départ de ${left.poi.name}, passage automatique au point suivant : ${result.poi.name}.`,
	})
	return true
}

// A batch sent after a dead zone can hold an arrival, the departure and the next arrival:
// each passage starts at its departure reading, so the next round finds the next arrival
// in the same points. Bounded so a malformed trail can't loop.
const MAX_PASSAGES_PER_RECOMPUTE = 10

export async function checkArrivalsAndDeparturesOnRecompute(
	assetId: string,
	points: ReadonlyArray<JudgedPoint>,
	actor: { userId: string | null },
): Promise<void> {
	for (let round = 0; round < MAX_PASSAGES_PER_RECOMPUTE; round++) {
		await checkPoiAssignmentArrivalOnRecompute(assetId, points, actor)
		if (!(await checkTourDepartureOnRecompute(assetId, points, actor))) return
	}
}
