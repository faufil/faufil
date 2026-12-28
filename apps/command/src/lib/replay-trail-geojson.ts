import type { ReplayMapState } from '@/lib/replay-track'
import type { TrailBreadcrumbsResult } from '@/lib/trail-breadcrumbs'

const REPLAY_TRAIL_OPACITY = 0.9

// One LineString per Moyen, the unsampled line up to T. Unlike the live
// trail (one feature per edge for the fade), a replay line can hold thousands of
// points and is rebuilt every frame: a single feature keeps that cost flat.
export function buildReplayTrailGeoJSON(
	replay: ReplayMapState,
	assetColorsMap: ReadonlyMap<string, string>,
): TrailBreadcrumbsResult['lineGeoJSON'] {
	const features: TrailBreadcrumbsResult['lineGeoJSON']['features'] = []
	for (const trail of replay.trails) {
		if (trail.coordinates.length < 2) continue
		features.push({
			type: 'Feature',
			geometry: { type: 'LineString', coordinates: trail.coordinates },
			properties: {
				assetId: trail.assetId,
				color: assetColorsMap.get(trail.assetId) ?? '#f97316',
				opacity: REPLAY_TRAIL_OPACITY,
			},
		})
	}
	return { type: 'FeatureCollection', features }
}
