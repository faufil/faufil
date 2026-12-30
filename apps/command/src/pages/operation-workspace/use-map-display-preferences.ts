import { useState } from 'react'

import {
	type TrailSmoothingStepMinutes,
	type TrailWindowMinutes,
	loadMapStyleId,
	loadShowAssetLabels,
	loadShowPoiLabels,
	loadTrailSmoothingStepMinutes,
	loadTrailWindowMinutes,
} from '@/lib/map-preferences'
import type { MapStyleId } from '@/lib/map-styles'

// per-device map display preferences, read once at mount. Each change
// is persisted by the « Affichage de la carte » panel (map-display/), on either side of 768 px,
// so the returned object is exactly its props.
export function useMapDisplayPreferences() {
	const [mapStyleId, setMapStyleId] = useState<MapStyleId>(() => loadMapStyleId(localStorage))
	const [showAssetLabels, setShowAssetLabels] = useState(() =>
		loadShowAssetLabels(window.localStorage),
	)
	const [showPoiLabels, setShowPoiLabels] = useState(() => loadShowPoiLabels(window.localStorage))
	const [trailSmoothingStepMinutes, setTrailSmoothingStepMinutes] =
		useState<TrailSmoothingStepMinutes>(() => loadTrailSmoothingStepMinutes(window.localStorage))
	const [trailWindowMinutes, setTrailWindowMinutes] = useState<TrailWindowMinutes>(() =>
		loadTrailWindowMinutes(window.localStorage),
	)
	return {
		mapStyleId,
		setMapStyleId,
		showAssetLabels,
		setShowAssetLabels,
		showPoiLabels,
		setShowPoiLabels,
		trailSmoothingStepMinutes,
		setTrailSmoothingStepMinutes,
		trailWindowMinutes,
		setTrailWindowMinutes,
	}
}
