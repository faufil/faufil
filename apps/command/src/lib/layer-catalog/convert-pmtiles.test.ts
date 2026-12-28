import { describe, expect, it } from 'vitest'

import { type CatalogSourceEntry, convertCatalogEntry } from './convert'

// The Arcep mobile coverage, one PMTiles per operator (catalog of 2026-12-23,
// address shortened).
const ARCEP_ORANGE: CatalogSourceEntry = {
	id: 'fr-arcep-4g-orange',
	name: 'Arcep - Orange 4G Mobile Coverage (Mainland France)',
	type: 'pmtiles',
	category: 'utilities',
	url: 'https://example.org/data-arcep-coverage/arcep-4g-orange.pmtiles',
	country_iso: 'FR',
	bbox: [-5.2, 41.3, 9.6, 51.1],
	license: 'Licence Ouverte / Etalab 2.0',
	attribution: '© Arcep, Mon réseau mobile',
	layer: 'couverture',
}

describe('PMTiles catalog entries', () => {
	it('become a source the server copies, with the layer to draw', () => {
		expect(convertCatalogEntry(ARCEP_ORANGE)).toMatchObject({
			kind: 'vector-source',
			draft: {
				attribution: '© Arcep, Mon réseau mobile',
				source: { format: 'pmtiles', url: ARCEP_ORANGE.url, layer: 'couverture' },
			},
		})
	})

	it('are refused without a layer, or off https', () => {
		expect(convertCatalogEntry({ ...ARCEP_ORANGE, layer: null })).toEqual({
			kind: 'unsupported',
			reason: 'pmtiles-no-layer',
		})
		expect(
			convertCatalogEntry({ ...ARCEP_ORANGE, url: 'http://example.org/a.pmtiles' }),
		).toMatchObject({ kind: 'unsupported', reason: 'pmtiles-not-https' })
	})
})
