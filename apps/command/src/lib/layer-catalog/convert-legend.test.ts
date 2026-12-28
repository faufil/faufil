import { describe, expect, it } from 'vitest'

import { type CatalogSourceEntry, convertCatalogEntry } from './convert'

// Real entry (2026-12-22) carrying a published legend.
const GPW_DENSITY_XYZ: CatalogSourceEntry = {
	id: 'global-gibs-gpw-population-density-2020',
	name: 'NASA SEDAC GPWv4 - Population Density 2020',
	type: 'xyz',
	category: 'population',
	url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GPW_Population_Density_2020/default/default/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png',
	crs: 'EPSG:3857',
	license: 'CC-BY-4.0',
	attribution: 'NASA SEDAC / CIESIN',
	legend_url: 'https://gibs.earthdata.nasa.gov/legends/GPW_Population_Density_2020_V.png',
}

describe('convertCatalogEntry legend', () => {
	it('carries the published legend into the draft', () => {
		const result = convertCatalogEntry(GPW_DENSITY_XYZ)
		expect(result.kind).toBe('raster-tiles')
		if (result.kind !== 'raster-tiles') return
		expect(result.draft.legendUrl).toBe(
			'https://gibs.earthdata.nasa.gov/legends/GPW_Population_Density_2020_V.png',
		)
	})

	it('leaves the legend out when the entry has none, or a non-https one', () => {
		const { legend_url: _none, ...withoutLegend } = GPW_DENSITY_XYZ
		for (const entry of [
			withoutLegend,
			{ ...GPW_DENSITY_XYZ, legend_url: 'http://example.org/l.png' },
		]) {
			const result = convertCatalogEntry(entry)
			if (result.kind !== 'raster-tiles') throw new Error('expected a draft')
			expect(result.draft).not.toHaveProperty('legendUrl')
		}
	})
})
