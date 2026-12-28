import type {
	CircleLayerProps,
	LayerProps,
	SymbolLayerProps,
} from '@maplibre/maplibre-react-native'

import { mapColors } from '../theme/map-colors'

// The danger sign of a dangerous POI: a small white disc with a dark rim at the
// marker chip's top right, holding a red warning triangle. The triangle's shape is the
// signal, so it reads without color; the white disc and dark rim keep it legible on
// light and dark basemaps alike. Both layers sit in the marker source, after its icon
// layer, so the sign draws over the chip.

export const MARKER_DANGER_BADGE_LAYER_ID = 'poi-danger-badge-layer'
export const MARKER_DANGER_ICON_LAYER_ID = 'poi-danger-icon-layer'

// The style-spec form of a layer's props (`paint`, `layout`), not the legacy `style` one.
type SpecLayer<T extends LayerProps> = Exclude<Extract<LayerProps, { type: T['type'] }>, T>

// Pixels from the marker's center to the sign's: onto the chip's rim (radius 14).
const OFFSET: [number, number] = [11, -11]

// Unclustered dangerous POIs only. The gate is in the filter, like the dispatch pulse's.
const filter: SpecLayer<CircleLayerProps>['filter'] = [
	'all',
	['!', ['has', 'point_count']],
	['==', ['get', 'dangerous'], true],
]

export const DANGER_BADGE_LAYER: SpecLayer<CircleLayerProps> = {
	id: MARKER_DANGER_BADGE_LAYER_ID,
	type: 'circle',
	filter,
	paint: {
		'circle-radius': 8,
		'circle-color': mapColors.symbolWhite,
		'circle-stroke-width': 1.5,
		'circle-stroke-color': mapColors.darkInk,
		'circle-translate': OFFSET,
	},
}

export const DANGER_ICON_LAYER: SpecLayer<SymbolLayerProps> = {
	id: MARKER_DANGER_ICON_LAYER_ID,
	type: 'symbol',
	filter,
	layout: {
		// The sprite of the « AlertTriangle » icon, already loaded with the marker images.
		'icon-image': 'poi-alert-triangle',
		'icon-size': 11 / 64,
		'icon-allow-overlap': true,
		'icon-ignore-placement': true,
	},
	paint: { 'icon-color': mapColors.danger, 'icon-translate': OFFSET },
}
