import type { LayerSpecification } from 'maplibre-gl'
import { describe, expect, it } from 'vitest'

import {
	HILLSHADE_LAYER_ID,
	HILLSHADE_PAINT,
	basemapHillshade,
	hillshadeBeforeLayerId,
} from './map-hillshade'
import { syncTerrain } from './map-terrain'
import { TERRAIN_ON as ON, STREETS_LAYERS } from './map-terrain-state.test-kit'
import { fakeTerrainMap } from './map-terrain.test-kit'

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

describe('basemapHillshade', () => {
	it('shades the drawn basemaps, darker on « Nuit », and not the aerial photos', () => {
		expect(['streets', 'positron', 'ign-plan'].map((id) => basemapHillshade(id as never))).toEqual([
			'light',
			'light',
			'light',
		])
		expect(basemapHillshade('dark')).toBe('dark')
		expect(basemapHillshade('satellite')).toBeNull()
		expect(basemapHillshade('ign-ortho')).toBeNull()
	})
})

describe('hillshade shade', () => {
	it('draws the soft shading on the light basemaps', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, ON)
		expect(fake.map.getLayer(HILLSHADE_LAYER_ID)?.paint).toEqual({
			'hillshade-method': 'igor',
			'hillshade-exaggeration': 0.45,
			'hillshade-shadow-color': '#4a4038',
			'hillshade-accent-color': '#4a4038',
			'hillshade-highlight-color': '#ffffff',
		})
	})

	it('takes the night shading once the basemap switches to « Nuit »', () => {
		const fake = fakeTerrainMap(STREETS_LAYERS)
		syncTerrain(fake.map as never, ON)
		fake.map.removeLayer(HILLSHADE_LAYER_ID)
		syncTerrain(fake.map as never, { ...ON, hillshade: 'dark' })
		expect(fake.map.getLayer(HILLSHADE_LAYER_ID)?.paint).toEqual(HILLSHADE_PAINT.dark)
		expect(HILLSHADE_PAINT.dark).toMatchObject({
			'hillshade-exaggeration': 0.55,
			'hillshade-shadow-color': '#000000',
			'hillshade-highlight-color': '#8a97a8',
		})
	})
})
