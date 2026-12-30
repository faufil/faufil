import type {
	HillshadeLayerSpecification,
	LayerSpecification,
	Map as MaplibreMap,
	RasterDEMSourceSpecification,
} from 'maplibre-gl'

import type { MapStyleId } from './map-styles'

export const HILLSHADE_SOURCE_ID = 'navis-hillshade-dem'
export const HILLSHADE_LAYER_ID = 'navis-hillshade'

// The drawn basemaps get a hillshade: relief alone reads poorly on flat colours.
// Aerial photos already show it; Topo and Humanitaire draw their own. MapLibre's default
// shading drowns the roads and names, so a soft one, darker and duller on « Nuit ».
export type HillshadeShade = 'light' | 'dark'
const HILLSHADE_SHADES: Partial<Record<MapStyleId, HillshadeShade>> = {
	streets: 'light',
	positron: 'light',
	'ign-plan': 'light',
	dark: 'dark',
}
export function basemapHillshade(styleId: MapStyleId): HillshadeShade | null {
	return HILLSHADE_SHADES[styleId] ?? null
}

type HillshadePaint = NonNullable<HillshadeLayerSpecification['paint']>
export const HILLSHADE_PAINT: Record<HillshadeShade, HillshadePaint> = {
	light: {
		'hillshade-method': 'igor',
		'hillshade-exaggeration': 0.45,
		'hillshade-shadow-color': '#4a4038',
		'hillshade-accent-color': '#4a4038',
		'hillshade-highlight-color': '#ffffff',
	},
	dark: {
		'hillshade-method': 'igor',
		'hillshade-exaggeration': 0.55,
		'hillshade-shadow-color': '#000000',
		'hillshade-accent-color': '#000000',
		'hillshade-highlight-color': '#8a97a8',
	},
}

// Under the roads and the names (OpenFreeMap's `transportation`, IGN's `routier`/`ferre`),
// so under every layer of ours too, since those all sit above the basemap.
const ABOVE_HILLSHADE = /^(transportation|aeroway|routier|ferre)/
export function hillshadeBeforeLayerId(
	layers: readonly LayerSpecification[] | undefined,
): string | undefined {
	return layers?.find(
		(layer) =>
			layer.type === 'symbol' ||
			('source-layer' in layer && ABOVE_HILLSHADE.test(layer['source-layer'] ?? '')),
	)?.id
}

type HillshadeMap = Pick<
	MaplibreMap,
	'getSource' | 'addSource' | 'removeSource' | 'getLayer' | 'addLayer' | 'removeLayer' | 'getStyle'
>

// A basemap switch drops the layer, so the shade of the new basemap comes with it.
export function syncHillshade(
	map: HillshadeMap,
	shade: HillshadeShade | null,
	source: RasterDEMSourceSpecification,
): void {
	if (shade && !map.getLayer(HILLSHADE_LAYER_ID)) {
		if (!map.getSource(HILLSHADE_SOURCE_ID)) map.addSource(HILLSHADE_SOURCE_ID, source)
		const layer: HillshadeLayerSpecification = {
			id: HILLSHADE_LAYER_ID,
			type: 'hillshade',
			source: HILLSHADE_SOURCE_ID,
			paint: HILLSHADE_PAINT[shade],
		}
		map.addLayer(layer, hillshadeBeforeLayerId(map.getStyle()?.layers))
	}
	if (shade) return
	if (map.getLayer(HILLSHADE_LAYER_ID)) map.removeLayer(HILLSHADE_LAYER_ID)
	if (map.getSource(HILLSHADE_SOURCE_ID)) map.removeSource(HILLSHADE_SOURCE_ID)
}
