import { describe, expect, it } from 'vitest'

import { HILLSHADE_LAYER_ID, HILLSHADE_SOURCE_ID } from './map-hillshade'
import { TERRAIN_ATTRIBUTION, TERRAIN_SOURCE_ID, syncRelief, syncTerrain } from './map-terrain'
import { TERRAIN_ON as ON, STREETS_LAYERS } from './map-terrain-state.test-kit'
import { fakeTerrainMap } from './map-terrain.test-kit'
import { terrainZoomBoost } from './terrain-zoom-boost'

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
		syncTerrain(fake.map as never, { ...ON, hillshade: null })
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

describe('relief seen from afar', () => {
	it('multiplies the chosen exaggeration by the boost of the zoom', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS, 6)
		syncTerrain(fake.map as never, { ...ON, exaggeration: 2 })
		expect(fake.map.terrain?.exaggeration).toBe(24)
	})

	it('keeps the chosen relief from zoom 11 on', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS, 11)
		syncTerrain(fake.map as never, { ...ON, exaggeration: 1.5 })
		expect(fake.map.terrain?.exaggeration).toBe(1.5)
	})

	it('follows a zoom on the live terrain without building a new one', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS, 6)
		syncTerrain(fake.map as never, ON)
		for (const zoom of [7, 8, 9, 10, 11, 12]) {
			fake.map.zoom = zoom
			syncRelief(fake.map as never, ON)
			expect(fake.map.terrain?.exaggeration).toBeCloseTo(terrainZoomBoost(zoom), 6)
		}
		expect(fake.map.setTerrain).toHaveBeenCalledTimes(1)
		expect(fake.map.triggerRepaint).toHaveBeenCalledTimes(5) // 11 and 12 share ×1
		expect(fake.terrain()?.exaggeration).toBe(1)
	})
})
