import { haversineDistanceMeters } from './geo'
import { projectPositionOntoRoute } from './route-progress'
import type { RouteGeometry, RouteStep } from './routing'

export interface NextManeuver {
	// The step whose maneuver the field user is currently approaching — the turn to
	// announce, Google-Maps style ("in 200 m, turn left").
	step: RouteStep
	// Distance from `position` to that maneuver, measured *along the route's own
	// polyline* (not straight-line) — the remaining fraction of the current segment
	// plus every whole segment up to the maneuver point.
	distanceMeters: number
}

// Resolves which turn App Terrain's Navigation-mode banner should show from
// a live position. ORS orders its steps contiguously and each step's `wayPoints` is
// `[startIndex, endIndex]` into the route geometry's own coordinate array, with the
// step's instruction performed at `startIndex` (you then travel to `endIndex`, where
// the next step begins). So the *upcoming* maneuver is the first step that begins
// strictly ahead of where the user currently sits on the polyline — and its maneuver
// point is that step's own `startIndex`. The final "arrive" step (a zero-length
// `[k, k]`) is selected the same way, so the banner naturally ends on the
// destination rather than going blank near the end.
//
// Returns null when there's nothing to announce: no steps at all (a route ORS gave
// no turn-by-turn for — nautical/aerial straight-line, or an unavailable engine), a
// degenerate geometry, or a position already at/past the last maneuver point.
export function computeNextManeuver(
	geometry: RouteGeometry,
	steps: RouteStep[],
	position: { lat: number; lon: number },
): NextManeuver | null {
	const coords = geometry.coordinates
	if (steps.length === 0 || coords.length < 2) return null

	const { segmentIndex, point } = projectPositionOntoRoute(geometry, position)

	// The user sits on segment [segmentIndex, segmentIndex + 1]; the maneuver of the
	// step they're currently within is already behind them, so the next one to
	// announce is the first step that *starts* beyond this segment's start vertex.
	const nextStep = steps.find((step) => step.wayPoints[0] > segmentIndex)
	if (!nextStep) return null

	const maneuverIndex = nextStep.wayPoints[0]
	if (maneuverIndex >= coords.length) return null

	// Sum along the polyline from the user's projected point up to the maneuver
	// vertex: the leftover of the current segment, then each whole segment after it.
	let distanceMeters = 0
	let previous: [number, number] = point
	for (let i = segmentIndex + 1; i <= maneuverIndex; i++) {
		const vertex = coords[i] as [number, number]
		distanceMeters += haversineDistanceMeters(
			{ lat: previous[1], lon: previous[0] },
			{ lat: vertex[1], lon: vertex[0] },
		)
		previous = vertex
	}

	return { step: nextStep, distanceMeters }
}
