// Converters from a raw layer catalog entry to a draft the add
// window fills: raster tiles the browser draws, or a source the server reads
// through the import wizard. One converter per catalog `type` in CONVERTERS;
// search and dialog only know the draft kinds. Shared by the snapshot script
// and the tests.

import { isValidMapLayerLegendUrl, isValidMapLayerUrlTemplate } from '@faufil/domain'

import { convertPmtiles } from './convert-pmtiles'
import { convertArcgisMapServer, convertTms, convertWms } from './convert-raster'
import type { CatalogSourceEntry, ConversionResult, RasterTilesDraft } from './convert-types'
import {
	convertArcgisFeatureServer,
	convertArchive,
	convertGeoJson,
	convertGeoPackage,
	convertOverpass,
	convertWfs,
} from './convert-vector'
import { deriveSourceLabel } from './source-label'

export type {
	CatalogSourceEntry,
	CatalogVectorSource,
	ConversionResult,
	RasterTilesDraft,
	VectorSourceDraft,
} from './convert-types'
export { deriveSourceLabel } from './source-label'

// Only an https legend the server will accept is kept.
function withLegend(draft: RasterTilesDraft, entry: CatalogSourceEntry): RasterTilesDraft {
	const legendUrl = entry.legend_url
	if (!legendUrl || !isValidMapLayerLegendUrl(legendUrl)) return draft
	return { ...draft, legendUrl }
}

type Converter = (entry: CatalogSourceEntry) => ConversionResult

function unsupported(reason: string): ConversionResult {
	return { kind: 'unsupported', reason }
}

// Web Mercator tile matrix sets: the only grid MapLibre raster tiles can read
// without reprojection (same constraint as the IGN styles, map-styles-raster.ts).
const WEB_MERCATOR_TILE_MATRIX_SETS = new Set(['pm', '3857', 'epsg:3857', 'googlemapscompatible'])

function convertXyz(entry: CatalogSourceEntry): ConversionResult {
	if (!isValidMapLayerUrlTemplate(entry.url)) return unsupported('xyz-invalid-template')
	return {
		kind: 'raster-tiles',
		draft: {
			sourceLabel: deriveSourceLabel(entry),
			urlTemplate: entry.url,
			attribution: entry.attribution,
		},
	}
}

const WMTS_OVERRIDDEN_PARAMS = new Set([
	'service',
	'request',
	'version',
	'tilematrix',
	'tilerow',
	'tilecol',
])

// A QGIS-style GetCapabilities URL (LAYER, STYLE, TILEMATRIXSET, FORMAT) is
// rewritten to a KVP GetTile template. Raw `key=value` chunks are kept as is so
// percent-encoding (STYLE=PCI%20vecteur) survives untouched.
function convertWmts(entry: CatalogSourceEntry): ConversionResult {
	const questionMark = entry.url.indexOf('?')
	if (questionMark === -1) return unsupported('wmts-no-query')
	const base = entry.url.slice(0, questionMark)
	const chunks = entry.url
		.slice(questionMark + 1)
		.split('&')
		.filter((chunk) => chunk.length > 0)

	const params = new Map<string, string>()
	for (const chunk of chunks) {
		const equals = chunk.indexOf('=')
		const key = (equals === -1 ? chunk : chunk.slice(0, equals)).toLowerCase()
		params.set(key, equals === -1 ? '' : chunk.slice(equals + 1))
	}

	const tileMatrixSet = params.get('tilematrixset')
	if (!params.get('layer') || !tileMatrixSet) return unsupported('wmts-missing-params')
	if (!WEB_MERCATOR_TILE_MATRIX_SETS.has(decodeURIComponent(tileMatrixSet).toLowerCase())) {
		return unsupported('wmts-not-web-mercator')
	}

	const kept = chunks.filter((chunk) => {
		const equals = chunk.indexOf('=')
		const key = (equals === -1 ? chunk : chunk.slice(0, equals)).toLowerCase()
		return !WMTS_OVERRIDDEN_PARAMS.has(key)
	})
	const withDefaults = [...kept]
	if (!params.has('style')) withDefaults.push('STYLE=default')
	if (!params.has('format')) withDefaults.push('FORMAT=image/png')

	const urlTemplate = `${base}?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&${withDefaults.join('&')}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`
	if (!isValidMapLayerUrlTemplate(urlTemplate)) return unsupported('wmts-invalid-template')

	return {
		kind: 'raster-tiles',
		draft: {
			sourceLabel: deriveSourceLabel(entry),
			urlTemplate,
			attribution: entry.attribution,
		},
	}
}

// Catalog `type` → converter. A type absent here is rejected with its reason
// (`type-…`), listed by the snapshot script.
const CONVERTERS: Record<string, Converter> = {
	xyz: convertXyz,
	tms: convertTms,
	wmts: convertWmts,
	wms: convertWms,
	arcgismapserver: convertArcgisMapServer,
	geojson: convertGeoJson,
	wfs: convertWfs,
	overpass: convertOverpass,
	arcgisfeatureserver: convertArcgisFeatureServer,
	fgb: convertGeoPackage,
	archive: convertArchive,
	pmtiles: convertPmtiles,
}

export function convertCatalogEntry(entry: CatalogSourceEntry): ConversionResult {
	// Dated layers (`{time}` placeholder) resolve to a different URL every day.
	if (entry.url.includes('{time}') || entry.time) return unsupported('time-placeholder')
	const converter = CONVERTERS[entry.type]
	if (!converter) return unsupported(`type-${entry.type}`)
	const result = converter(entry)
	if (result.kind !== 'raster-tiles') return result
	return { kind: 'raster-tiles', draft: withLegend(result.draft, entry) }
}
