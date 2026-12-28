import { isValidMapLayerUrlTemplate } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { type CatalogSourceEntry, convertCatalogEntry } from './convert'
import { overpassQuery } from './convert-vector'

const OSM_XYZ: CatalogSourceEntry = {
	id: 'global-osm-standard',
	name: 'OpenStreetMap Standard',
	type: 'xyz',
	category: 'basemap',
	url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
	crs: 'EPSG:3857',
	license: 'ODbL-1.0',
	attribution: '© OpenStreetMap contributors',
}

// Every other type of the catalog, from real entries (2026-12-22).
function rasterTemplateOf(entry: CatalogSourceEntry): string {
	const result = convertCatalogEntry(entry)
	if (result.kind !== 'raster-tiles') throw new Error(`not raster: ${JSON.stringify(result)}`)
	expect(isValidMapLayerUrlTemplate(result.draft.urlTemplate)).toBe(true)
	return result.draft.urlTemplate
}

function vectorSourceOf(entry: CatalogSourceEntry) {
	const result = convertCatalogEntry(entry)
	if (result.kind !== 'vector-source') throw new Error(`not vector: ${JSON.stringify(result)}`)
	return result.draft.source
}

describe('convertCatalogEntry, raster types', () => {
	it('keeps the {-y} row of a TMS entry', () => {
		const tms = {
			...OSM_XYZ,
			type: 'tms',
			url: 'https://imagico.de/map/osmim_tiles.php?layer=usgs_250k_ant&z={z}&x={x}&y={-y}',
		}
		expect(rasterTemplateOf(tms)).toBe(tms.url)
	})

	it('flips a TMS entry written with {y}', () => {
		expect(
			rasterTemplateOf({ ...OSM_XYZ, type: 'tms', url: 'https://t.example/{z}/{x}/{y}.png' }),
		).toBe('https://t.example/{z}/{x}/{-y}.png')
	})

	it('turns a WMS entry into a GetMap request per Web Mercator tile', () => {
		const template = rasterTemplateOf({
			...OSM_XYZ,
			type: 'wms',
			url: 'https://wms.geo.admin.ch/?SERVICE=WMS&VERSION=1.3.0&LAYERS=ch.swisstopo.pixelkarte-farbe&FORMAT=image/jpeg',
		})
		expect(template).toBe(
			'https://wms.geo.admin.ch/?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=ch.swisstopo.pixelkarte-farbe&FORMAT=image/jpeg&STYLES=&CRS=EPSG:3857&TRANSPARENT=TRUE&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}',
		)
	})

	it('names the projection SRS for a WMS before 1.3', () => {
		expect(
			rasterTemplateOf({
				...OSM_XYZ,
				type: 'wms',
				url: 'https://w.example/wms?VERSION=1.1.1&LAYERS=a&SRS=EPSG:4326&BBOX=0,0,1,1',
			}),
		).toContain('&SRS=EPSG:3857&')
	})

	it('rejects a WMS not announced in Web Mercator, and one serving GeoTIFF', () => {
		const wms = { ...OSM_XYZ, type: 'wms', url: 'https://w.example/wms?LAYERS=a' }
		expect(convertCatalogEntry({ ...wms, crs: 'EPSG:4326' })).toMatchObject({
			reason: 'wms-not-3857',
		})
		expect(convertCatalogEntry({ ...wms, url: `${wms.url}&FORMAT=image/geotiff` })).toMatchObject({
			reason: 'wms-not-an-image',
		})
	})

	it('asks an ArcGIS image service for one image per tile box', () => {
		expect(
			rasterTemplateOf({
				...OSM_XYZ,
				type: 'arcgismapserver',
				url: 'https://ic.imagery1.arcgis.com/arcgis/rest/services/Sentinel2_10m_LandCover/ImageServer',
			}),
		).toBe(
			'https://ic.imagery1.arcgis.com/arcgis/rest/services/Sentinel2_10m_LandCover/ImageServer/exportImage?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png&transparent=true&f=image',
		)
	})
})

describe('convertCatalogEntry, types the server reads', () => {
	it('reads a GeoJSON by its plain address, without the GDAL prefix', () => {
		expect(
			vectorSourceOf({
				...OSM_XYZ,
				type: 'geojson',
				url: '/vsicurl/https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson',
			}),
		).toEqual({
			format: 'geojson',
			url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson',
		})
	})

	it('moves the feature type of a WFS out of its address', () => {
		expect(
			vectorSourceOf({
				...OSM_XYZ,
				type: 'wfs',
				url: 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&TYPENAMES=BDTOPO_V3:commune',
			}),
		).toEqual({
			format: 'wfs',
			url: 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0',
			typeName: 'BDTOPO_V3:commune',
		})
	})

	it('keeps the tags of an Overpass entry, and refuses anything else', () => {
		const overpass = {
			...OSM_XYZ,
			type: 'overpass',
			url: 'amenity=hospital|tower:type=communication',
		}
		expect(vectorSourceOf(overpass)).toEqual({
			format: 'overpass',
			filter: 'amenity=hospital|tower:type=communication',
		})
		expect(convertCatalogEntry({ ...overpass, url: 'node(1);out;' })).toMatchObject({
			reason: 'overpass-invalid-filter',
		})
	})

	it('reads a FeatureServer or MapServer layer as ArcGIS', () => {
		for (const url of [
			'https://gis.unocha.org/server/rest/services/COD/GBL_COD_Admin0/FeatureServer/0',
			'https://gis.ngdc.noaa.gov/arcgis/rest/services/web_mercator/hazards/MapServer/5',
		]) {
			expect(vectorSourceOf({ ...OSM_XYZ, type: 'arcgisfeatureserver', url })).toEqual({
				format: 'arcgis',
				url,
			})
		}
	})

	it('reads one level of a GeoPackage (the catalog types it fgb)', () => {
		expect(
			vectorSourceOf({
				...OSM_XYZ,
				type: 'fgb',
				url: '/vsicurl/https://geodata.ucdavis.edu/gadm/gadm4.1/gpkg/gadm41_ABW.gpkg',
				layer: 'ADM_ADM_0',
			}),
		).toEqual({
			format: 'geopackage',
			url: 'https://geodata.ucdavis.edu/gadm/gadm4.1/gpkg/gadm41_ABW.gpkg',
			layer: 'ADM_ADM_0',
		})
	})

	it('reads a zip by address', () => {
		const url =
			'https://s3.dualstack.us-east-1.amazonaws.com/production-raw-data-api/ISO3/ERI/roads/lines/hotosm_eri_roads_lines_gpkg.zip'
		expect(vectorSourceOf({ ...OSM_XYZ, type: 'archive', url })).toEqual({
			format: 'archive',
			url,
		})
	})
})

describe('overpassQuery', () => {
	it('asks every tag over the box, with the nodes of ways and relations, in XML', () => {
		expect(
			overpassQuery('amenity=hospital|building', {
				west: 4.8,
				south: 45.7,
				east: 4.9,
				north: 45.8,
			}),
		).toBe(
			'[timeout:180];\n(\n  nwr["amenity"="hospital"](45.700000,4.800000,45.800000,4.900000);\n  nwr["building"](45.700000,4.800000,45.800000,4.900000);\n);\nout body;\n>;\nout skel qt;',
		)
	})
})
