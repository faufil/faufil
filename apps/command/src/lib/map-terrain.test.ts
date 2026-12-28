import type { LayerSpecification } from 'maplibre-gl'
import { describe, expect, it } from 'vitest'

import {
	HILLSHADE_LAYER_ID,
	HILLSHADE_SOURCE_ID,
	TERRAIN_ATTRIBUTION,
	TERRAIN_SOURCE_ID,
	type TerrainState,
	basemapTakesHillshade,
	hillshadeBeforeLayerId,
	loadTerrainEnabled,
	loadTerrainExaggeration,
	persistTerrainEnabled,
	persistTerrainExaggeration,
	syncTerrain,
} from './map-terrain'
import { fakeTerrainMap } from './map-terrain.test-kit'
import { MAPTERHORN_TILES_URL } from './terrain-source'

const STREETS_LAYERS = [
	{ id: 'background', type: 'background' },
	{ id: 'landcover', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover' },
	{ id: 'road_minor', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation' },
	{ id: 'place_city', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place' },
] as LayerSpecification[]

const ON: TerrainState = {
	tilesUrl: MAPTERHORN_TILES_URL,
	enabled: true,
	relief: true,
	hillshade: true,
	exaggeration: 1,
}

function requestsMapterhorn(sources: Map<string, { tiles?: string[] }>) {
	return [...sources.values()].some((source) =>
		source.tiles?.some((url) => url.includes('mapterhorn')),
	)
}

describe('syncTerrain', () => {
	it('adds no source at all while the box is unticked', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, { ...ON, enabled: false })
		expect(requestsMapterhorn(fake.sources)).toBe(false)
		expect(fake.terrain()).toBeNull()
	})

	it('drapes the map on the Mapterhorn relief at the chosen exaggeration', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, { ...ON, exaggeration: 2.5 })
		expect(fake.sources.get(TERRAIN_SOURCE_ID)).toMatchObject({
			tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
			encoding: 'terrarium',
			tileSize: 512,
			maxzoom: 15,
		})
		expect(fake.terrain()).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 2.5 })
	})

	it('changes the exaggeration in place', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, ON)
		syncTerrain(fake.map as never, { ...ON, exaggeration: 3 })
		expect(fake.terrain()?.exaggeration).toBe(3)
	})

	it('puts the hillshade on its own source, under the roads and names', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, ON)
		expect(fake.sources.has(HILLSHADE_SOURCE_ID)).toBe(true)
		expect(fake.layerIds()).toEqual([
			'background',
			'landcover',
			HILLSHADE_LAYER_ID,
			'road_minor',
			'place_city',
		])
	})

	it('leaves aerial photos without hillshade', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, { ...ON, hillshade: false })
		expect(fake.layerIds()).not.toContain(HILLSHADE_LAYER_ID)
		expect(fake.sources.has(HILLSHADE_SOURCE_ID)).toBe(false)
	})

	it('lays the relief flat for a tool and keeps the sources for its return', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, ON)
		syncTerrain(fake.map as never, { ...ON, relief: false })
		expect(fake.terrain()).toBeNull()
		expect(fake.sources.has(TERRAIN_SOURCE_ID)).toBe(true)
	})

	it('removes everything it added once the box is unticked', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, ON)
		syncTerrain(fake.map as never, { ...ON, enabled: false })
		expect(fake.sources.size).toBe(0)
		expect(fake.layerIds()).not.toContain(HILLSHADE_LAYER_ID)
		expect(fake.terrain()).toBeNull()
	})

	it("takes an instance's own tiles without a single request to Mapterhorn", () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		const tilesUrl = 'https://app.example.org/tiles/data/relief/{z}/{x}/{y}.webp'
		syncTerrain(fake.map as never, { ...ON, tilesUrl })
		expect(fake.sources.get(TERRAIN_SOURCE_ID)?.tiles).toEqual([tilesUrl])
		expect(fake.sources.get(HILLSHADE_SOURCE_ID)?.tiles).toEqual([tilesUrl])
		expect(fake.sources.get(TERRAIN_SOURCE_ID)).toMatchObject({
			attribution: TERRAIN_ATTRIBUTION,
		})
		expect(requestsMapterhorn(fake.sources)).toBe(false)
	})

	it('puts back what a basemap switch dropped', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, ON)
		fake.sources.clear()
		fake.map.setTerrain(null)
		fake.map.removeLayer(HILLSHADE_LAYER_ID)
		syncTerrain(fake.map as never, ON)
		expect(fake.terrain()).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 1 })
		expect(fake.layerIds()).toContain(HILLSHADE_LAYER_ID)
	})
})

describe('hillshadeBeforeLayerId', () => {
	it('finds the first IGN road layer', () => {
		const layers = [
			{ id: 'fond', type: 'fill', source: 'plan', 'source-layer': 'fond_opaque' },
			{ id: 'courbes', type: 'line', source: 'plan', 'source-layer': 'oro_courbe' },
			{ id: 'route', type: 'line', source: 'plan', 'source-layer': 'routier_route' },
		] as LayerSpecification[]
		expect(hillshadeBeforeLayerId(layers)).toBe('route')
	})

	it('goes on top of a style with neither roads nor names', () => {
		expect(hillshadeBeforeLayerId([{ id: 'fond', type: 'background' }])).toBeUndefined()
	})
})

describe('basemapTakesHillshade', () => {
	it('shades the drawn basemaps, not the aerial photos', () => {
		expect(
			['streets', 'positron', 'dark', 'ign-plan'].every((id) => basemapTakesHillshade(id as never)),
		).toBe(true)
		expect(basemapTakesHillshade('satellite')).toBe(false)
		expect(basemapTakesHillshade('ign-ortho')).toBe(false)
	})
})

describe('terrain preferences', () => {
	it('starts in 2D at ×1', () => {
		const storage = new Map<string, string>()
		const getItem = (key: string) => storage.get(key) ?? null
		expect(loadTerrainEnabled({ getItem })).toBe(false)
		expect(loadTerrainExaggeration({ getItem })).toBe(1)
	})

	it('reads back the box and the exaggeration, ignoring an unknown factor', () => {
		const storage = new Map<string, string>()
		const getItem = (key: string) => storage.get(key) ?? null
		const setItem = (key: string, value: string) => storage.set(key, value)
		persistTerrainEnabled({ setItem }, true)
		persistTerrainExaggeration({ setItem }, 2.5)
		expect(loadTerrainEnabled({ getItem })).toBe(true)
		expect(loadTerrainExaggeration({ getItem })).toBe(2.5)
		storage.set('faufil-map-terrain-exaggeration', '7')
		expect(loadTerrainExaggeration({ getItem })).toBe(1)
	})
})
