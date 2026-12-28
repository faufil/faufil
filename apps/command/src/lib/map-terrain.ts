import type { LayerSpecification, Map as MaplibreMap } from 'maplibre-gl'

import type { MapStyleId } from './map-styles'

// The 3D view's terrain. Its tiles' address is lib/terrain-source.ts's; the data, so
// the credit, is Mapterhorn's wherever it is served from.
export const TERRAIN_ATTRIBUTION =
	'<a href="https://mapterhorn.com/attribution" target="_blank">© Mapterhorn</a>'
// Two sources on the same tiles, as MapLibre advises: the terrain mesh and the hillshade
// read the DEM at different resolutions, and sharing one source degrades both.
export const TERRAIN_SOURCE_ID = 'navis-terrain-dem'
export const HILLSHADE_SOURCE_ID = 'navis-hillshade-dem'
export const HILLSHADE_LAYER_ID = 'navis-hillshade'
// The tilejson gives no maxzoom: past 15, MapLibre overzooms the last level.
const TERRAIN_MAXZOOM = 15
export const TERRAIN_PITCH = 60

export const TERRAIN_EXAGGERATIONS = [1, 1.5, 2, 2.5, 3] as const
export type TerrainExaggeration = (typeof TERRAIN_EXAGGERATIONS)[number]

// The drawn basemaps get a hillshade: relief alone reads poorly on flat colours.
// Aerial photos already show it; Topo and Humanitaire draw their own.
const HILLSHADE_STYLE_IDS: ReadonlySet<MapStyleId> = new Set([
	'streets',
	'positron',
	'dark',
	'ign-plan',
])
export function basemapTakesHillshade(styleId: MapStyleId): boolean {
	return HILLSHADE_STYLE_IDS.has(styleId)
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

export interface TerrainState {
	tilesUrl: string // lib/terrain-source.ts
	// Sources present at all: false means no relief tile is ever requested.
	enabled: boolean
	// The mesh itself; off while a tool that records a place is open.
	relief: boolean
	hillshade: boolean
	exaggeration: TerrainExaggeration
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
>

function demSource(tilesUrl: string) {
	return {
		type: 'raster-dem' as const,
		tiles: [tilesUrl],
		encoding: 'terrarium' as const,
		tileSize: 512,
		maxzoom: TERRAIN_MAXZOOM,
		attribution: TERRAIN_ATTRIBUTION,
	}
}

function syncHillshade(map: TerrainMap, wanted: boolean, tiles: string) {
	if (wanted && !map.getLayer(HILLSHADE_LAYER_ID)) {
		if (!map.getSource(HILLSHADE_SOURCE_ID)) map.addSource(HILLSHADE_SOURCE_ID, demSource(tiles))
		const layer = {
			id: HILLSHADE_LAYER_ID,
			type: 'hillshade' as const,
			source: HILLSHADE_SOURCE_ID,
		}
		map.addLayer(layer, hillshadeBeforeLayerId(map.getStyle()?.layers))
	}
	if (!wanted && map.getLayer(HILLSHADE_LAYER_ID)) map.removeLayer(HILLSHADE_LAYER_ID)
	if (!wanted && map.getSource(HILLSHADE_SOURCE_ID)) map.removeSource(HILLSHADE_SOURCE_ID)
}

function syncRelief(map: TerrainMap, state: TerrainState) {
	const wanted = state.enabled && state.relief
	const current = map.getTerrain()
	if (wanted && current?.exaggeration !== state.exaggeration) {
		map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration: state.exaggeration })
	}
	if (!wanted && current) map.setTerrain(null)
}

// Idempotent: run on every `styledata`, since a basemap switch drops whatever we added.
// Throws "Style is not done loading" while a new style is still parsing; the next
// `styledata` gets another go, so the caller swallows it.
export function syncTerrain(map: TerrainMap, state: TerrainState): void {
	if (state.enabled && !map.getSource(TERRAIN_SOURCE_ID)) {
		map.addSource(TERRAIN_SOURCE_ID, demSource(state.tilesUrl))
	}
	syncRelief(map, state)
	syncHillshade(map, state.enabled && state.hillshade, state.tilesUrl)
	if (!state.enabled && map.getSource(TERRAIN_SOURCE_ID)) map.removeSource(TERRAIN_SOURCE_ID)
}

// Kept on the device, 3D off and ×1 by default.
const TERRAIN_ENABLED_KEY = 'faufil-map-terrain'
const TERRAIN_EXAGGERATION_KEY = 'faufil-map-terrain-exaggeration'

export function isTerrainExaggeration(value: number): value is TerrainExaggeration {
	return (TERRAIN_EXAGGERATIONS as readonly number[]).includes(value)
}

export function loadTerrainEnabled(storage: Pick<Storage, 'getItem'>): boolean {
	return storage.getItem(TERRAIN_ENABLED_KEY) === 'true'
}

export function persistTerrainEnabled(storage: Pick<Storage, 'setItem'>, value: boolean): void {
	storage.setItem(TERRAIN_ENABLED_KEY, String(value))
}

export function loadTerrainExaggeration(storage: Pick<Storage, 'getItem'>): TerrainExaggeration {
	const parsed = Number(storage.getItem(TERRAIN_EXAGGERATION_KEY))
	return isTerrainExaggeration(parsed) ? parsed : 1
}

export function persistTerrainExaggeration(
	storage: Pick<Storage, 'setItem'>,
	value: TerrainExaggeration,
): void {
	storage.setItem(TERRAIN_EXAGGERATION_KEY, String(value))
}
