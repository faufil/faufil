import { describe, expect, it } from 'vitest'

import { lotProvenance } from './import-lot-source'

describe('lotProvenance', () => {
	it('keeps a file name, and kml for a KML file only', () => {
		expect(lotProvenance(new File([], 'pei.KML'), null)).toEqual({
			sourceFilename: 'pei.KML',
			format: 'kml',
		})
		expect(lotProvenance(new File([], 'parcelles.gpkg'), null).format).toBe('geojson')
	})

	it('keeps the host of an address alone, never its key', () => {
		const address = 'https://data.grandlyon.com/geoserver/wfs?apikey=secret&typeName=velov'
		expect(lotProvenance(null, address)).toEqual({
			sourceFilename: 'data.grandlyon.com',
			format: 'geojson',
		})
	})
})
