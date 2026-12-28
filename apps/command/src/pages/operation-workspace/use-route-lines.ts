import { useMemo } from 'react'

import { type RouteLinesGeoJSONParams, buildRouteLinesGeoJSON } from '@/lib/operation-map-geometry'
import type { RouterOutputs } from '@/lib/trpc'

type ActiveAssignment = RouterOutputs['poiAssignment']['listActive'][number]
type AssignmentRoute = RouterOutputs['poiAssignment']['listRoutes'][number]

// The itinéraires of the active Dépêches: the lines to draw, and the Dépêches whose
// route is still being computed.
export function useRouteLines({
	hidden,
	routes,
	activePoiAssignments,
	...focus
}: {
	// A routing layer drawn by the caller replaces these lines.
	hidden: boolean
	routes: readonly AssignmentRoute[]
	activePoiAssignments: readonly ActiveAssignment[]
} & Pick<
	RouteLinesGeoJSONParams,
	'assetById' | 'statusById' | 'selectedAssetIds' | 'hoveredAssetId' | 'positions'
>) {
	const { assetById, statusById, selectedAssetIds, hoveredAssetId, positions } = focus
	const activeAssignmentById = useMemo(
		() => new Map(activePoiAssignments.map((a) => [a.id, a])),
		[activePoiAssignments],
	)

	// §5.4/§2.1-§2.3 — only `ok` routes draw; three render tiers (see buildRouteLinesGeoJSON).
	const routeLinesGeoJSON = useMemo(
		() =>
			buildRouteLinesGeoJSON({
				routes: hidden ? [] : routes,
				activeAssignmentById,
				assetById,
				statusById,
				selectedAssetIds,
				hoveredAssetId,
				positions,
			}),
		[
			hidden,
			routes,
			activeAssignmentById,
			assetById,
			statusById,
			selectedAssetIds,
			hoveredAssetId,
			positions,
		],
	)

	// A `computing` route never carries a geometry (filtered out of
	// routeLinesGeoJSON above, same as `not_found`/`unavailable`), so without this the
	// line would just silently vanish and reappear across a (re)computation. Surfaced
	// per-Assignment rather than one global "something is computing" banner — several
	// dispatches can be recomputing at once for unrelated reasons (a POI edit, a manual
	// move, deviation, or the manual button below), and a viewer needs to tell which.
	const computingAssignments = useMemo(
		() =>
			routes
				.filter((route) => route.status === 'computing')
				.map((route) => activeAssignmentById.get(route.poiAssignmentId))
				.filter((assignment): assignment is NonNullable<typeof assignment> => assignment != null),
		[routes, activeAssignmentById],
	)

	return { routeLinesGeoJSON, computingAssignments }
}
