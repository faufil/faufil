import { OPENFREEMAP_GLYPHS, type RasterBasemapId, buildRasterStyle } from '@faufil/domain'
import type { StyleSpecification } from '@maplibre/maplibre-react-native'

// The four raster basemaps (« Plan IGN » is vector, see map-styles.ts). Tile sources live once in
// `@faufil/domain` (raster-basemaps.ts); this file only types them for MapLibre RN.
// One divergence from App PC, `glyphs`: the app draws its own labels on
// top, and without it the raster IGN Plan lost its markers and Zones along with them.
const rasterStyle = (id: RasterBasemapId): StyleSpecification =>
	buildRasterStyle(id, { glyphs: OPENFREEMAP_GLYPHS })

export const SATELLITE_STYLE = rasterStyle('satellite')
export const TOPO_STYLE = rasterStyle('topo')
export const IGN_ORTHO_STYLE = rasterStyle('ign-ortho')
export const HOT_STYLE = rasterStyle('hot')
