import { describe, expect, it } from 'vitest'

import { linkedSource } from './linked-source'

describe('linkedSource', () => {
	it('takes the zoom range from the PMTiles header', () => {
		const source = linkedSource(
			{ vector_layers: [{ id: 'couverture' }] },
			{ minZoom: 4, maxZoom: 11 },
		)
		expect(source).toEqual({ sourceLayers: ['couverture'], minzoom: 4, maxzoom: 11 })
	})

	it('keeps the range of a file GDAL wrote', () => {
		expect(linkedSource({ vector_layers: [] }, { minZoom: 0, maxZoom: 14 })).toMatchObject({
			minzoom: 0,
			maxzoom: 14,
		})
	})

	it('has no source layer when the metadata lists none', () => {
		expect(linkedSource({}, { minZoom: 0, maxZoom: 14 }).sourceLayers).toEqual([])
	})
})
