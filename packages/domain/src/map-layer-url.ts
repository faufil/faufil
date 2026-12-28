// A raster XYZ/WMTS tile template must contain the three
// placeholders a tile fetch substitutes tile by tile. A bare WMS endpoint (no
// placeholders at all) is the most common wrong paste an Admin makes, and gets
// the explicit-remedy message the UI shows rather than
// a generic "invalid URL".
//
// Two more shapes are tiles too: `{-y}` (a TMS grid, rows counted from
// the south, drawn with MapLibre's `tms` scheme) and `{bbox-epsg-3857}` (one
// WMS or ArcGIS image per tile, asked for by the tile's Web Mercator box).
export function isValidMapLayerUrlTemplate(url: string): boolean {
	if (!url.startsWith('https://')) return false
	if (url.includes(BBOX_PLACEHOLDER)) return true
	const hasRow = url.includes('{y}') || url.includes(TMS_ROW_PLACEHOLDER)
	return hasRow && ['{z}', '{x}'].every((placeholder) => url.includes(placeholder))
}

export const TMS_ROW_PLACEHOLDER = '{-y}'
const BBOX_PLACEHOLDER = '{bbox-epsg-3857}'

// What MapLibre's raster source is given for a stored template: it knows no
// `{-y}`, it flips `{y}` itself under the `tms` scheme.
export function rasterTileSourceOf(urlTemplate: string): {
	tiles: string[]
	scheme: 'xyz' | 'tms'
} {
	if (!urlTemplate.includes(TMS_ROW_PLACEHOLDER)) return { tiles: [urlTemplate], scheme: 'xyz' }
	return { tiles: [urlTemplate.replaceAll(TMS_ROW_PLACEHOLDER, '{y}')], scheme: 'tms' }
}
