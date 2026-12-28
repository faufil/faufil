import type { ReplayTrack } from '@/lib/replay-track'
import type { TrailBreadcrumbsResult } from '@/lib/trail-breadcrumbs'

const REPLAY_GHOST_OPACITY = 0.35

// The whole session's line of each Moyen, drawn dotted and pale under the
// solid part already travelled: the operator sees where the Moyen goes next. Built
// once per session (`tracks` keeps its identity while T moves).
export function buildReplayGhostGeoJSON(
	tracks: ReadonlyArray<ReplayTrack>,
	assetColorsMap: ReadonlyMap<string, string>,
): TrailBreadcrumbsResult['lineGeoJSON'] {
	const features: TrailBreadcrumbsResult['lineGeoJSON']['features'] = []
	for (const track of tracks) {
		if (track.coordinates.length < 2) continue
		features.push({
			type: 'Feature',
			geometry: { type: 'LineString', coordinates: track.coordinates },
			properties: {
				assetId: track.assetId,
				color: assetColorsMap.get(track.assetId) ?? '#f97316',
				opacity: REPLAY_GHOST_OPACITY,
			},
		})
	}
	return { type: 'FeatureCollection', features }
}
