import { describe, expect, it } from 'vitest'

import { isValidMapLayerUrlTemplate, rasterTileSourceOf } from './map-layer-url'

// TMS rows and WMS/ArcGIS images per tile box (map-layer.test.ts covers XYZ/WMTS).
describe('isValidMapLayerUrlTemplate, other tile shapes', () => {
	it('accepts a TMS template with {-y}', () => {
		expect(isValidMapLayerUrlTemplate('https://example.com/tms/{z}/{x}/{-y}.png')).toBe(true)
	})

	it('accepts a WMS GetMap template with {bbox-epsg-3857}', () => {
		expect(
			isValidMapLayerUrlTemplate(
				'https://example.com/wms?SERVICE=WMS&REQUEST=GetMap&LAYERS=a&CRS=EPSG:3857&BBOX={bbox-epsg-3857}',
			),
		).toBe(true)
	})

	it('still refuses a {bbox-epsg-3857} template over http', () => {
		expect(isValidMapLayerUrlTemplate('http://example.com/wms?BBOX={bbox-epsg-3857}')).toBe(false)
	})
})

describe('rasterTileSourceOf', () => {
	it('passes an XYZ template through', () => {
		expect(rasterTileSourceOf('https://example.com/{z}/{x}/{y}.png')).toEqual({
			tiles: ['https://example.com/{z}/{x}/{y}.png'],
			scheme: 'xyz',
		})
	})

	it('turns {-y} into {y} under the tms scheme', () => {
		expect(rasterTileSourceOf('https://example.com/{z}/{x}/{-y}.png')).toEqual({
			tiles: ['https://example.com/{z}/{x}/{y}.png'],
			scheme: 'tms',
		})
	})
})
