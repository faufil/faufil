import { type RasterBasemapId, buildRasterStyle } from '@faufil/domain'
import type { StyleSpecification } from 'maplibre-gl'

// The raster basemaps (« Plan IGN » is vector now, see map-styles.ts). Tile sources live once in
// `@faufil/domain` (raster-basemaps.ts); this file only types them for maplibre-gl.
// They also carry `glyphs` (the vector basemaps' host), so the labels of
// the Objets de calque show on them.
const glyphs = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
const rasterStyle = (id: RasterBasemapId): StyleSpecification => buildRasterStyle(id, { glyphs })

export const SATELLITE_STYLE = rasterStyle('satellite')
export const TOPO_STYLE = rasterStyle('topo')
export const IGN_ORTHO_STYLE = rasterStyle('ign-ortho')
export const HOT_STYLE = rasterStyle('hot')
