import { measureLabelWidth } from '@/lib/label-width'
import { truncateMarkerLabel } from '@/lib/marker-label'
import { ASSET_LABEL_FONT, POI_LABEL_FONT } from '@/lib/marker-label-fonts'

import type { MeasureLabel } from './map-measure/measure-labels'

// Géométrie des étiquettes d'AssetMarkerView/PoiMarkerView (`text-xs px-1`), pour les collisions.
export const MARKER_BADGE_RADIUS_PX = 12
export const LABEL_HEIGHT_PX = 16
const ASSET_LABEL_EXTRA_X = 20 // Moyen : point de statut (6 + 4px), contour 1px
const LABEL_PADDING_X = 8
const MEASURE_LABEL_EXTRA_X = 12 // Le temps de « Mesurer », `px-1` et l'écart

// Le nom d'un Moyen, suivi du temps vers la cible de « Mesurer » quand il y en a un.
export function assetLabelWidth(name: string, measured: MeasureLabel | undefined): number {
	const width = measureLabelWidth(truncateMarkerLabel(name), ASSET_LABEL_FONT, ASSET_LABEL_EXTRA_X)
	if (!measured) return width
	return width + measureLabelWidth(measured.text, ASSET_LABEL_FONT, MEASURE_LABEL_EXTRA_X)
}

export function poiLabelWidth(name: string): number {
	return measureLabelWidth(name, POI_LABEL_FONT, LABEL_PADDING_X)
}
