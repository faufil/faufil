import { isValidMapLayerUrlTemplate } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { type CatalogSourceEntry, convertCatalogEntry, deriveSourceLabel } from './convert'

// Real entries of the layer catalog (2026-12-18), trimmed to the read fields.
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

const IGN_CADASTRE_WMTS: CatalogSourceEntry = {
	id: 'fr-ign-cadastre-wmts',
	name: 'IGN Géoplateforme - Cadastral Parcels (Parcellaire Express PCI)',
	type: 'wmts',
	category: 'admin',
	url: 'https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetCapabilities&LAYER=CADASTRALPARCELS.PARCELLAIRE_EXPRESS&STYLE=PCI%20vecteur&TILEMATRIXSET=PM&FORMAT=image/png',
	crs: 'EPSG:3857',
	country_iso: 'FR',
	license: 'Licence Ouverte / Etalab 2.0',
	attribution: '© DGFiP / IGN - Géoplateforme',
}

const NGI_WMTS: CatalogSourceEntry = {
	id: 'be-ngi-cartoweb-topo',
	name: 'NGI CartoWeb Topo',
	type: 'wmts',
	category: 'basemap',
	url: 'https://cartoweb.wmts.ngi.be/1.0.0/WMTSCapabilities.xml?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetCapabilities&LAYER=topo&STYLE=default&TILEMATRIXSET=3857&FORMAT=image/png',
	crs: 'EPSG:3857',
	country_iso: 'BE',
	license: 'CC-BY-4.0',
	attribution: '© NGI-IGN',
}

describe('convertCatalogEntry', () => {
	it('keeps a valid XYZ template as is', () => {
		const result = convertCatalogEntry(OSM_XYZ)
		expect(result).toEqual({
			kind: 'raster-tiles',
			draft: {
				sourceLabel: 'OSM',
				urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
				attribution: '© OpenStreetMap contributors',
			},
		})
	})

	it('rewrites a WMTS GetCapabilities URL (TILEMATRIXSET=PM) to a GetTile template', () => {
		const result = convertCatalogEntry(IGN_CADASTRE_WMTS)
		expect(result.kind).toBe('raster-tiles')
		if (result.kind !== 'raster-tiles') return
		expect(result.draft.urlTemplate).toBe(
			'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=CADASTRALPARCELS.PARCELLAIRE_EXPRESS&STYLE=PCI%20vecteur&TILEMATRIXSET=PM&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
		)
		expect(result.draft.sourceLabel).toBe('IGN')
		expect(isValidMapLayerUrlTemplate(result.draft.urlTemplate)).toBe(true)
	})

	it('accepts the TILEMATRIXSET=3857 spelling and keeps the path of the endpoint', () => {
		const result = convertCatalogEntry(NGI_WMTS)
		expect(result.kind).toBe('raster-tiles')
		if (result.kind !== 'raster-tiles') return
		expect(result.draft.urlTemplate).toContain(
			'https://cartoweb.wmts.ngi.be/1.0.0/WMTSCapabilities.xml?SERVICE=WMTS&REQUEST=GetTile',
		)
		expect(result.draft.urlTemplate).toContain('TILEMATRIXSET=3857')
		expect(isValidMapLayerUrlTemplate(result.draft.urlTemplate)).toBe(true)
	})

	it('rejects a WMTS that is not in Web Mercator', () => {
		const lambert = {
			...IGN_CADASTRE_WMTS,
			url: IGN_CADASTRE_WMTS.url.replace('TILEMATRIXSET=PM', 'TILEMATRIXSET=LAMB93_10cm'),
		}
		expect(convertCatalogEntry(lambert)).toEqual({
			kind: 'unsupported',
			reason: 'wmts-not-web-mercator',
		})
	})

	it('rejects a dated layer ({time} placeholder)', () => {
		const dated: CatalogSourceEntry = {
			...OSM_XYZ,
			id: 'global-gibs-daily',
			url: 'https://gibs.example.org/{time}/{z}/{y}/{x}.jpg',
			time: { offset_days: -1, step: 'day', format: 'YYYY-MM-DD' },
		}
		expect(convertCatalogEntry(dated)).toEqual({
			kind: 'unsupported',
			reason: 'time-placeholder',
		})
	})

	it('rejects a type no converter reads, naming it', () => {
		expect(convertCatalogEntry({ ...OSM_XYZ, type: 'vectortile' })).toEqual({
			kind: 'unsupported',
			reason: 'type-vectortile',
		})
	})
})

describe('deriveSourceLabel', () => {
	it('uses a known provider from the id', () => {
		expect(deriveSourceLabel({ id: 'ch-swisstopo-lightbasemap', attribution: '© swisstopo' })).toBe(
			'swisstopo',
		)
	})

	it('falls back to the first part of the attribution, without prefix or copyright sign', () => {
		expect(deriveSourceLabel({ id: 'global-esri-x', attribution: 'Sources: Esri, Maxar' })).toBe(
			'Esri',
		)
	})

	it('truncates a long attribution at a word boundary', () => {
		const label = deriveSourceLabel({
			id: 'global-nasa-x',
			attribution: 'NASA EOSDIS Global Imagery Browse Services',
		})
		expect(label.length).toBeLessThanOrEqual(40)
		expect(label).toBe('NASA EOSDIS Global Imagery Browse')
	})
})
