import { setCrewDisplay, useCrewDisplay } from '@/lib/crew-display-preference'
import { defaultMapStyleId } from '@/lib/default-map-style'
import {
	DEFAULT_TRAIL_SMOOTHING_STEP_MINUTES,
	DEFAULT_TRAIL_WINDOW_MINUTES,
	persistMapStyleId,
	persistShowAssetLabels,
	persistShowPoiLabels,
	persistTrailSmoothingStepMinutes,
	persistTrailWindowMinutes,
} from '@/lib/map-preferences'
import {
	setShowPositionEstimate,
	useShowPositionEstimate,
} from '@/lib/position-estimate-preference'
import { MAP_STYLE_URL } from '@/lib/runtime-config'

import type { MapSettingsProps } from './map-settings-props'

/**
 * « Rétablir »: whether a setting of the panel differs from its default, and putting them
 * all back. The defaults are those of a device that never chose: the 3D view is not one of
 * them, it has its own button.
 */
export function useMapDisplayReset(settings: MapSettingsProps) {
	const positionEstimate = useShowPositionEstimate()
	const crewDisplay = useCrewDisplay()
	const defaultStyle = defaultMapStyleId(MAP_STYLE_URL)

	const changed =
		settings.mapStyleId !== defaultStyle ||
		!settings.showAssetLabels ||
		!settings.showPoiLabels ||
		positionEstimate ||
		crewDisplay !== 'shape' ||
		settings.trailWindowMinutes !== DEFAULT_TRAIL_WINDOW_MINUTES ||
		settings.trailSmoothingStepMinutes !== DEFAULT_TRAIL_SMOOTHING_STEP_MINUTES

	function reset() {
		const storage = window.localStorage
		settings.setMapStyleId(defaultStyle)
		persistMapStyleId(storage, defaultStyle)
		settings.setShowAssetLabels(true)
		persistShowAssetLabels(storage, true)
		settings.setShowPoiLabels(true)
		persistShowPoiLabels(storage, true)
		settings.setTrailWindowMinutes(DEFAULT_TRAIL_WINDOW_MINUTES)
		persistTrailWindowMinutes(storage, DEFAULT_TRAIL_WINDOW_MINUTES)
		settings.setTrailSmoothingStepMinutes(DEFAULT_TRAIL_SMOOTHING_STEP_MINUTES)
		persistTrailSmoothingStepMinutes(storage, DEFAULT_TRAIL_SMOOTHING_STEP_MINUTES)
		setShowPositionEstimate(false)
		setCrewDisplay('shape')
	}

	return { changed, reset }
}
