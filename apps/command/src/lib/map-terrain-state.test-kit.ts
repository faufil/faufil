import type { LayerSpecification } from 'maplibre-gl'

import type { TerrainState } from './map-terrain'
import { MAPTERHORN_TILES_URL } from './terrain-source'

// A Rues-like layer stack: a fill under the roads, then the names.
export const STREETS_LAYERS = [
	{ id: 'background', type: 'background' },
	{ id: 'landcover', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover' },
	{ id: 'road_minor', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation' },
	{ id: 'place_city', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place' },
] as LayerSpecification[]

export const TERRAIN_ON: TerrainState = {
	tilesUrl: MAPTERHORN_TILES_URL,
	enabled: true,
	relief: true,
	hillshade: 'light',
	exaggeration: 1,
}
