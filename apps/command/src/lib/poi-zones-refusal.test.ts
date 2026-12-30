import type { LayerImportSummary } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { planImport } from './layer-import-plan'

function summary(overrides: Partial<LayerImportSummary> = {}): LayerImportSummary {
	return {
		format: 'geojson',
		featureCount: 48,
		byGeometry: { point: 48, line: 0, polygon: 0 },
		validCount: 48,
		invalidCount: 0,
		attributes: ['name'],
		crs: { name: 'WGS 84', epsg: 4326 },
		extent: [4, 43, 5, 44],
		inPerimeterCount: null,
		layerNames: ['points'],
		asLinkedLayer: false,
		...overrides,
	}
}

const file = { perimeterOnly: false }

describe('poiZonesRefusal', () => {
	it('offers POI and Zones for any format the server read, with a point or a polygon', () => {
		const gpkg = summary({ format: 'geopackage', byGeometry: { point: 0, line: 3, polygon: 2 } })
		expect(planImport(gpkg, file).poiZonesRefusal).toBeNull()
		const wfs = summary({ format: 'wfs' })
		expect(planImport(wfs, file).poiZonesRefusal).toBeNull()
	})

	it('says why POI and Zones are greyed out', () => {
		const lines = summary({ byGeometry: { point: 0, line: 48, polygon: 0 } })
		expect(planImport(lines, file).poiZonesRefusal).toBe('lines-only')
		const pmtiles = summary({ format: 'pmtiles', validCount: 0 })
		expect(planImport(pmtiles, file).poiZonesRefusal).toBe('pmtiles')
	})
})
