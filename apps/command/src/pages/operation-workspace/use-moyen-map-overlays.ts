import { useMemo } from 'react'

import {
	type DispatchStraightLinesParams,
	buildDispatchStraightLinesGeoJSON,
} from '@/lib/dispatch-straight-lines'

import { useAssetMarkerBadges } from './use-asset-marker-badges'

type BadgeParams = Parameters<typeof useAssetMarkerBadges>[0]

// What the Moyen marker carries on top of its own shape: the badges (and the
// alarm set for grouped points) and the straight dashed line of a Dépêche without route.
export function useMoyenMapOverlays(params: BadgeParams & DispatchStraightLinesParams) {
	const badges = useAssetMarkerBadges(params)
	const { assignments, routes, positions, poiById, selectedAssetIds, hoveredAssetId } = params
	const straightLinesGeoJSON = useMemo(
		() =>
			buildDispatchStraightLinesGeoJSON({
				assignments,
				routes,
				positions,
				poiById,
				selectedAssetIds,
				hoveredAssetId,
			}),
		[assignments, routes, positions, poiById, selectedAssetIds, hoveredAssetId],
	)
	return { ...badges, straightLinesGeoJSON }
}
