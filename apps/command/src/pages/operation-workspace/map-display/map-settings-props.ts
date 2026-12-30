import type { Dispatch, SetStateAction } from 'react'

import type { TrailSmoothingStepMinutes, TrailWindowMinutes } from '@/lib/map-preferences'
import type { MapStyleId } from '@/lib/map-styles'

import type { MapTerrain } from '../use-map-terrain'

/** What « Affichage de la carte » reads and changes, persisted (map-preferences.ts). */
export interface MapSettingsProps {
	mapStyleId: MapStyleId
	setMapStyleId: Dispatch<SetStateAction<MapStyleId>>
	trailSmoothingStepMinutes: TrailSmoothingStepMinutes
	setTrailSmoothingStepMinutes: Dispatch<SetStateAction<TrailSmoothingStepMinutes>>
	showAssetLabels: boolean
	setShowAssetLabels: Dispatch<SetStateAction<boolean>>
	trailWindowMinutes: TrailWindowMinutes
	setTrailWindowMinutes: Dispatch<SetStateAction<TrailWindowMinutes>>
	showPoiLabels: boolean
	setShowPoiLabels: Dispatch<SetStateAction<boolean>>
}

/** The same, with the 3D view. */
export type MapSettingsControlProps = MapSettingsProps & { terrain: MapTerrain }
