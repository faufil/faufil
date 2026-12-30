import type { Map as MaplibreMap, RasterDEMSourceSpecification } from 'maplibre-gl'

import { type HillshadeShade, syncHillshade } from './map-hillshade'
import { terrainZoomBoost } from './terrain-zoom-boost'

// The 3D view's terrain. Its tiles' address is lib/terrain-source.ts's; the data, so
// the credit, is Mapterhorn's wherever it is served from.
export const TERRAIN_ATTRIBUTION =
	'<a href="https://mapterhorn.com/attribution" target="_blank">© Mapterhorn</a>'
// The hillshade has its own source on the same tiles, as MapLibre advises: the mesh and the
// hillshade read the DEM at different resolutions, and sharing one source degrades both.
export const TERRAIN_SOURCE_ID = 'navis-terrain-dem'
// The tilejson gives no maxzoom: past 15, MapLibre overzooms the last level.
const TERRAIN_MAXZOOM = 15
export const TERRAIN_PITCH = 60

export const TERRAIN_EXAGGERATIONS = [1, 1.5, 2, 2.5, 3] as const
export type TerrainExaggeration = (typeof TERRAIN_EXAGGERATIONS)[number]

export function isTerrainExaggeration(value: number): value is TerrainExaggeration {
	return (TERRAIN_EXAGGERATIONS as readonly number[]).includes(value)
}

export interface TerrainState {
	tilesUrl: string // lib/terrain-source.ts
	// Sources present at all: false means no relief tile is ever requested.
	enabled: boolean
	// The mesh itself; off while a tool that records a place is open.
	relief: boolean
	hillshade: HillshadeShade | null // null: no hillshade on this basemap
	exaggeration: TerrainExaggeration // the one chosen, before the zoom boost
}

type TerrainMap = Pick<
	MaplibreMap,
	| 'getSource'
	| 'addSource'
	| 'removeSource'
	| 'getLayer'
	| 'addLayer'
	| 'removeLayer'
	| 'getTerrain'
	| 'setTerrain'
	| 'getStyle'
	| 'getZoom'
	| 'triggerRepaint'
> & { terrain: { exaggeration: number } | null }

function demSource(tilesUrl: string): RasterDEMSourceSpecification {
	return {
		type: 'raster-dem',
		tiles: [tilesUrl],
		encoding: 'terrarium',
		tileSize: 512,
		maxzoom: TERRAIN_MAXZOOM,
		attribution: TERRAIN_ATTRIBUTION,
	}
}

// Run on every zoom too. MapLibre's terrain takes no zoom expression, and `setTerrain` on
// a terrain already there builds a new one without freeing the old one's GPU buffers: so
// it only creates the terrain, and a change of height goes to the live one, which MapLibre
// reads at each frame (the mesh, the camera's ground and the markers on it alike).
export function syncRelief(map: TerrainMap, state: TerrainState): void {
	const wanted = state.enabled && state.relief
	const current = map.getTerrain()
	if (!wanted) {
		if (current) map.setTerrain(null)
		return
	}
	const exaggeration = state.exaggeration * terrainZoomBoost(map.getZoom())
	if (!current || !map.terrain) {
		map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration })
	} else if (map.terrain.exaggeration !== exaggeration) {
		map.terrain.exaggeration = exaggeration
		current.exaggeration = exaggeration
		map.triggerRepaint()
	}
}

// Idempotent: run on every `styledata`, since a basemap switch drops whatever we added.
// Throws "Style is not done loading" while a new style is still parsing; the next
// `styledata` gets another go, so the caller swallows it.
export function syncTerrain(map: TerrainMap, state: TerrainState): void {
	if (state.enabled && !map.getSource(TERRAIN_SOURCE_ID)) {
		map.addSource(TERRAIN_SOURCE_ID, demSource(state.tilesUrl))
	}
	syncRelief(map, state)
	syncHillshade(map, state.enabled ? state.hillshade : null, demSource(state.tilesUrl))
	if (!state.enabled && map.getSource(TERRAIN_SOURCE_ID)) map.removeSource(TERRAIN_SOURCE_ID)
}
