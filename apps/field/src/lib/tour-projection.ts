// The Tournée the App Terrain shows: the server's copy plus the gestures
// still waiting in the outbox. Pure: the same copy and the same queue give the same Tournée,
// whether the app has stayed open or was killed and reopened without network.
//
// Only two gestures move a Tournée without network: the arrival at the point in progress, and
// « Naviguer vers le point suivant ». The new destination's route is the planned leg the server
// computed in advance (its path and its instructions), or a straight line where it found none.
import type { RouteGeometry, TourLeg } from '@faufil/domain'

import type { OutboxEntry } from './poi-outbox'
import type { RouterOutputs } from './trpc'

type Tour = RouterOutputs['tour']['list'][number]
type Head = NonNullable<Tour['head']>
type Destination = NonNullable<RouterOutputs['poiAssignment']['myCurrent']>
type Route = RouterOutputs['poiAssignment']['listRoutes'][number]

export interface ProjectionPoi {
	id: string
	name: string
	poiTypeId: string
	lat: number | null
	lon: number | null
	address?: string | null
}

export interface TourData {
	tours: Tour[] | undefined
	destination: Destination | null | undefined
	routes: Route[] | undefined
}

interface Args extends TourData {
	assetId: string
	pois: ReadonlyMap<string, ProjectionPoi>
	entries: readonly OutboxEntry[]
}

type Point = { lat: number; lon: number }
const pointOf = (poi: ProjectionPoi | undefined): Point | null =>
	poi && poi.lat !== null && poi.lon !== null ? { lat: poi.lat, lon: poi.lon } : null

// The leg's path and instructions, or a straight line from the point just left, without any.
// A leg without a path keeps its status (`not_found`, `unavailable`): its straight line is not a
// route to follow, so no deviation banner and no instruction read it. The Tournée trace draws it
// dotted grey (tour-trace.ts).
function routeOf(dispatch: Head, leg: TourLeg | undefined, from: Point | null, to: Point): Route {
	const ok = leg?.status === 'ok' && leg.geometry !== null
	const status = ok ? 'ok' : leg?.status === 'unreachable' ? 'not_found' : 'unavailable'
	const straight: RouteGeometry | null = from && {
		type: 'LineString',
		coordinates: [
			[from.lon, from.lat],
			[to.lon, to.lat],
		],
	}
	return {
		id: dispatch.id,
		poiAssignmentId: dispatch.id,
		status,
		geometry: ok ? leg.geometry : straight,
		durationSeconds: ok ? leg.durationSeconds : null,
		distanceMeters: ok ? leg.distanceMeters : null,
		steps: ok ? leg.steps : [],
		profile: 'pedestrian',
		activeZoneIds: [],
		computedAt: dispatch.startedAt,
		createdAt: dispatch.startedAt,
	}
}

// Dates are ISO strings on the wire (no transformer): the projection writes them the same way.
function projectedDispatch(
	entry: OutboxEntry & { kind: 'tour-advance' },
	operationId: string,
): Head {
	const at = new Date(entry.createdAt).toISOString()
	return {
		id: entry.id,
		operationId,
		poiId: entry.poiId,
		targetAssetId: null,
		assetId: entry.assetId,
		startedAt: at,
		endedAt: null,
		acknowledgedAt: at,
		arrivedAt: null,
		initialDistanceMeters: null,
		createdAt: at,
		updatedAt: at,
	}
}

// What the screens read in place of the server's answers, or null when nothing waits.
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one walk over the queue, the two gestures side by side read as the rules they are
export function projectTour({ assetId, pois, entries, ...server }: Args): TourData | null {
	const tour = server.tours?.find((candidate) => candidate.assetId === assetId)
	if (!tour) return null
	let { head } = tour
	let stops = [...tour.stops]
	let legs = tour.legs
	let destination = server.destination ?? null
	const routes = [...(server.routes ?? [])]
	// Where a straight line starts: the point in progress, or the one just reached.
	let last = pointOf(pois.get(head?.poiId ?? ''))
	let changed = false

	const waiting = entries
		.filter((entry) => entry.status !== 'failed')
		.sort((a, b) => a.createdAt - b.createdAt)
	for (const entry of waiting) {
		// Reached, with a point after it: the server ends the Dépêche, « Naviguer » comes next.
		// The last point keeps its « Arrivée en attente d'envoi » (planche 15).
		if (entry.kind === 'poi-mark-arrived' && head?.id === entry.poiAssignmentId && stops.length) {
			if (destination?.id === head.id) destination = null
			head = null
			changed = true
		}
		if (entry.kind !== 'tour-advance' || entry.assetId !== assetId || head) continue
		const stop = stops.find((candidate) => candidate.poiId === entry.poiId)
		const poi = pois.get(entry.poiId)
		const to = pointOf(poi)
		if (!stop || !poi || !to) continue
		head = projectedDispatch(entry, tour.head?.operationId ?? stop.operationId)
		stops = stops
			.filter((candidate) => candidate !== stop)
			.map((candidate, index) => ({ ...candidate, rank: index + 1 }))
		const leg = legs?.find((candidate) => candidate.poiId === entry.poiId)
		legs = legs?.filter((candidate) => candidate !== leg) ?? null
		destination = {
			...head,
			poiId: poi.id,
			poiName: poi.name,
			poiTypeId: poi.poiTypeId,
			lat: to.lat,
			lon: to.lon,
			poiAddress: poi.address ?? null,
		}
		routes.push(routeOf(head, leg, last, to))
		last = to
		changed = true
	}
	if (!changed) return null
	return {
		tours: server.tours?.map((candidate) =>
			candidate === tour ? { ...tour, head, stops, legs } : candidate,
		),
		destination,
		routes,
	}
}
