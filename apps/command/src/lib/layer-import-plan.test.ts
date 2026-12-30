import type { LayerImportSummary } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { baseName, droppedFileKind, planImport } from './layer-import-plan'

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

describe('planImport', () => {
	it('keeps a small source as objects and offers POI and Zones', () => {
		const plan = planImport(summary(), file)
		expect(plan).toEqual({
			linked: false,
			objectCount: 48,
			perimeterOffer: null,
			poiZonesRefusal: null,
		})
	})

	it('keeps exactly 2 000 objects as objects, like the server does', () => {
		expect(planImport(summary({ validCount: 2000 }), file).linked).toBe(false)
		const trimmed = summary({ validCount: 4030, asLinkedLayer: true, inPerimeterCount: 2000 })
		expect(planImport(trimmed, file).perimeterOffer).toBe(2000)
	})

	it('turns more than 2 000 objects into a linked layer and greys out POI and Zones', () => {
		const plan = planImport(summary({ validCount: 2001, asLinkedLayer: true }), file)
		expect(plan.linked).toBe(true)
		expect(plan.poiZonesRefusal).toBe('too-many')
	})

	it('offers the Périmètre only when it brings the count under the threshold', () => {
		const big = summary({ validCount: 4030, asLinkedLayer: true, inPerimeterCount: 40 })
		expect(planImport(big, file).perimeterOffer).toBe(40)
		const stillBig = summary({ validCount: 4030, asLinkedLayer: true, inPerimeterCount: 2500 })
		expect(planImport(stillBig, file).perimeterOffer).toBeNull()
		const noPerimeter = summary({ validCount: 4030, asLinkedLayer: true })
		expect(planImport(noPerimeter, file).perimeterOffer).toBeNull()
	})

	it('goes back to objects once the Périmètre is kept', () => {
		const big = summary({ validCount: 4030, asLinkedLayer: true, inPerimeterCount: 40 })
		const plan = planImport(big, { ...file, perimeterOnly: true })
		expect(plan.linked).toBe(false)
		expect(plan.objectCount).toBe(40)
		expect(plan.poiZonesRefusal).toBeNull()
	})
})

describe('droppedFileKind', () => {
	it('tells vectors, images and the rest apart', () => {
		expect(droppedFileKind('a.GPKG')).toBe('vector')
		expect(droppedFileKind('parcelles.zip')).toBe('vector')
		expect(droppedFileKind('boucle.gpx')).toBe('vector')
		expect(droppedFileKind('plan.JPG')).toBe('image')
		expect(droppedFileKind('notes.pdf')).toBe('unsupported')
	})
})

describe('baseName', () => {
	it('drops the extension', () => {
		expect(baseName('points-eau-massif.geojson')).toBe('points-eau-massif')
	})
})
