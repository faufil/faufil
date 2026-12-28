// One Tournée turned into its card: the head (the trip under way) then the
// planned stops, each with the time we expect to reach it. Pure, used by `buildRoutingView`.
import type { HeadRoute, RoutingCard, RoutingPoint, RoutingTour } from './routing-view'

export interface TourCardContext {
	assets: { id: string; name: string; paused?: boolean }[]
	assetNames: Map<string, string>
	poiNameOf: (poiId: string | null) => string | undefined
	positionOf: (poiId: string | null) => { lat: number; lon: number } | null
	headRoutes: HeadRoute[]
	now: number
}

// The arrival time at the head; null while its route is unknown.
function headArrival(headRoute: HeadRoute | undefined, now: number): number | null {
	if (headRoute?.durationSeconds == null) return null
	return Math.max(now, new Date(headRoute.computedAt).getTime() + headRoute.durationSeconds * 1000)
}

function headPoint(
	head: NonNullable<RoutingTour['head']>,
	eta: number | null,
	context: TourCardContext,
): RoutingPoint {
	const name = head.poiId
		? context.poiNameOf(head.poiId)
		: context.assetNames.get(head.targetAssetId ?? '')
	return {
		key: head.id,
		rank: 1,
		name: name ?? '',
		poiId: head.poiId,
		stopId: null,
		pinned: false,
		enRoute: true,
		eta,
		position: context.positionOf(head.poiId),
	}
}

export function buildTourCard(tour: RoutingTour, context: TourCardContext): RoutingCard {
	const { head } = tour
	const headRoute = head
		? context.headRoutes.find((route) => route.poiAssignmentId === head.id && route.status === 'ok')
		: undefined
	const points: RoutingPoint[] = []
	// The arrival time at the previous point; null once a leg is unknown.
	let clock: number | null = context.now
	if (head) {
		clock = headArrival(headRoute, context.now)
		points.push(headPoint(head, clock, context))
	}
	for (const stop of tour.stops) {
		const duration = tour.legs?.find((leg) => leg.poiId === stop.poiId)?.durationSeconds
		clock = clock !== null && duration != null ? clock + duration * 1000 : null
		points.push({
			key: stop.id,
			rank: points.length + 1,
			name: context.poiNameOf(stop.poiId) ?? '',
			poiId: stop.poiId,
			stopId: stop.id,
			pinned: stop.pinned,
			enRoute: false,
			eta: clock,
			position: context.positionOf(stop.poiId),
		})
	}
	return {
		assetId: tour.assetId,
		assetName: context.assetNames.get(tour.assetId) ?? '',
		points,
		canAdvance: !head && tour.stops.length > 0,
		paused: context.assets.some((asset) => asset.id === tour.assetId && asset.paused),
		currentLine: headRoute?.geometry ?? null,
		plannedLines: (tour.legs ?? []).flatMap((leg) => leg.geometry ?? []),
	}
}
