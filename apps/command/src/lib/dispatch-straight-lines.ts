import type { ActivePoiAssignmentInput, PoiAssignmentRouteInput } from './operation-map-geometry'

// A Moyen with an active Dépêche but no computed route (still computing,
// not found, routing unavailable, or none asked) is tied to its destination by a straight
// dashed blue line. Once a route exists, the route line alone is drawn, unchanged.

export const DISPATCH_STRAIGHT_LINE_COLOR = '#1d4ed8'

type LonLat = { lat: number; lon: number }

export interface DispatchStraightLinesParams {
	assignments: readonly ActivePoiAssignmentInput[]
	routes: readonly PoiAssignmentRouteInput[]
	positions: Readonly<Record<string, LonLat | undefined>>
	poiById: ReadonlyMap<string, { lat: number | null; lon: number | null }>
	selectedAssetIds: ReadonlySet<string>
	hoveredAssetId: string | null | undefined
}

function hasRoute(route: PoiAssignmentRouteInput | undefined): boolean {
	return route?.status === 'ok' && route.geometry !== null
}

function destinationOf(
	assignment: ActivePoiAssignmentInput,
	positions: DispatchStraightLinesParams['positions'],
	poiById: DispatchStraightLinesParams['poiById'],
): LonLat | null {
	if (assignment.targetAssetId) return positions[assignment.targetAssetId] ?? null
	const poi = assignment.poiId ? poiById.get(assignment.poiId) : undefined
	return poi && poi.lat !== null && poi.lon !== null ? { lat: poi.lat, lon: poi.lon } : null
}

export function buildDispatchStraightLinesGeoJSON(params: DispatchStraightLinesParams) {
	const { assignments, routes, positions, poiById, selectedAssetIds, hoveredAssetId } = params
	const routeByAssignment = new Map(routes.map((route) => [route.poiAssignmentId, route]))
	const hasAnyFocus = selectedAssetIds.size > 0 || (hoveredAssetId ?? null) !== null
	const features = []
	for (const assignment of assignments) {
		if (assignment.arrivedAt != null || hasRoute(routeByAssignment.get(assignment.id))) continue
		const from = positions[assignment.assetId]
		const to = destinationOf(assignment, positions, poiById)
		if (!from || !to || (from.lat === to.lat && from.lon === to.lon)) continue
		const focused =
			selectedAssetIds.has(assignment.assetId) || hoveredAssetId === assignment.assetId
		features.push({
			type: 'Feature' as const,
			id: assignment.id,
			geometry: {
				type: 'LineString' as const,
				coordinates: [
					[from.lon, from.lat],
					[to.lon, to.lat],
				],
			},
			properties: { assetId: assignment.assetId, opacity: hasAnyFocus && !focused ? 0.4 : 0.9 },
		})
	}
	return { type: 'FeatureCollection' as const, features }
}
