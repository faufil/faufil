// Tile sources of the four raster basemaps (« Plan IGN » went vector in
// Its style is served by the API), one definition for both
// apps. Plain data, no MapLibre dependency: each app's `map-styles-raster.ts` types
// the result with its own `StyleSpecification` (maplibre-gl on App PC,
// @maplibre/maplibre-react-native on App Terrain). The catalog (`map-styles.ts`)
// stays per-app, see `basemap.ts` for why.
import type { BasemapId } from './basemap'

export type RasterBasemapId = Extract<BasemapId, 'satellite' | 'topo' | 'ign-ortho' | 'hot'>

export interface RasterBasemapSource {
	/** Used as both the source id and the layer id. */
	sourceId: string
	tiles: string[]
	tileSize: 256
	minzoom?: number
	maxzoom: number
	attribution: string
}

// Géoplateforme (IGN) WMTS, France only. `TILEMATRIXSET=PM` is Web Mercator, same
// grid as every other source here, so no reprojection is needed.
const ignWmtsTile = (layer: string, format: string) =>
	`https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=${format}`

export const RASTER_BASEMAP_SOURCES: Record<RasterBasemapId, RasterBasemapSource> = {
	satellite: {
		sourceId: 'esri-world-imagery',
		tiles: [
			'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
		],
		tileSize: 256,
		maxzoom: 19,
		attribution: 'Esri, Maxar, Earthstar Geographics',
	},
	topo: {
		sourceId: 'open-topo-map',
		tiles: [
			'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
			'https://b.tile.opentopomap.org/{z}/{x}/{y}.png',
			'https://c.tile.opentopomap.org/{z}/{x}/{y}.png',
		],
		tileSize: 256,
		// No OpenTopoMap tiles past z17: MapLibre oversamples z17 instead of failing.
		maxzoom: 17,
		attribution: '© OpenTopoMap (CC-BY-SA)',
	},
	'ign-ortho': {
		sourceId: 'ign-ortho',
		tiles: [ignWmtsTile('HR.ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg')],
		tileSize: 256,
		minzoom: 6,
		maxzoom: 19,
		attribution: 'IGN',
	},
	hot: {
		sourceId: 'osm-hot',
		tiles: ['https://tile-a.openstreetmap.fr/hot/{z}/{x}/{y}.png'],
		tileSize: 256,
		maxzoom: 20,
		attribution: '© OpenStreetMap contributors, HOT',
	},
}

/** Same fonts as the OpenFreeMap vector styles, the "Noto Sans" stacks. */
export const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'

export interface RasterStyleOptions {
	/** Needed when the app draws its own labels on top of the raster. */
	glyphs?: string
}

/** A MapLibre style (version 8) with one raster source and one raster layer. */
export function buildRasterStyle(id: RasterBasemapId, options: RasterStyleOptions = {}) {
	const { sourceId, ...source } = RASTER_BASEMAP_SOURCES[id]
	return {
		version: 8 as const,
		...(options.glyphs ? { glyphs: options.glyphs } : {}),
		sources: { [sourceId]: { type: 'raster' as const, ...source } },
		layers: [{ id: sourceId, type: 'raster' as const, source: sourceId }],
	}
}
