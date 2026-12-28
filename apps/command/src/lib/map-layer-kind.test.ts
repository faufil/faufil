import { describe, expect, it } from 'vitest'

import { formatLayerKind } from './map-layer-kind'

describe('formatLayerKind', () => {
	it('reads a GetMap template as WMS', () => {
		expect(
			formatLayerKind(
				'https://wms.gebco.net/mapserv?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=GEBCO_LATEST&CRS=EPSG:3857&BBOX={bbox-epsg-3857}',
			),
		).toBe('WMS')
	})

	it('reads a flipped-row template as TMS', () => {
		expect(formatLayerKind('https://tiles.example.org/{z}/{x}/{-y}.png')).toBe('TMS')
	})

	it('reads a MapServer or ImageServer export as ArcGIS', () => {
		expect(
			formatLayerKind(
				'https://services.example.org/arcgis/rest/services/Relief/MapServer/export?bbox={bbox-epsg-3857}&bboxSR=3857&f=image',
			),
		).toBe('ArcGIS')
		expect(
			formatLayerKind(
				'https://services.example.org/arcgis/rest/services/Ortho/ImageServer/exportImage?bbox={bbox-epsg-3857}&f=image',
			),
		).toBe('ArcGIS')
	})

	it('reads a GetTile template as WMTS', () => {
		expect(
			formatLayerKind(
				'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&LAYER=CADASTRALPARCELS.PARCELLAIRE_EXPRESS&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
			),
		).toBe('WMTS')
	})

	it('reads anything else as XYZ', () => {
		expect(formatLayerKind('https://tile.openstreetmap.org/{z}/{x}/{y}.png')).toBe('XYZ')
	})
})
