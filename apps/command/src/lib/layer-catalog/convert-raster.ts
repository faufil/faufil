// Catalog types the browser draws as raster tiles besides XYZ and WMTS:
// TMS (`{-y}`, drawn with MapLibre's `tms` scheme), WMS and ArcGIS image
// services (one image per tile, asked for by its Web Mercator box).

import { isValidMapLayerUrlTemplate } from '@faufil/domain'

import type { CatalogSourceEntry, ConversionResult } from './convert-types'
import { deriveSourceLabel } from './source-label'

function unsupported(reason: string): ConversionResult {
	return { kind: 'unsupported', reason }
}

function rasterTiles(entry: CatalogSourceEntry, urlTemplate: string): ConversionResult {
	return {
		kind: 'raster-tiles',
		draft: {
			sourceLabel: deriveSourceLabel(entry),
			urlTemplate,
			attribution: entry.attribution,
		},
	}
}

// The catalog already writes TMS rows with `{-y}`; a TMS row with a plain `{y}`
// is flipped here so every stored TMS template reads the same way.
export function convertTms(entry: CatalogSourceEntry): ConversionResult {
	const urlTemplate = entry.url.includes('{-y}') ? entry.url : entry.url.replace('{y}', '{-y}')
	if (!isValidMapLayerUrlTemplate(urlTemplate)) return unsupported('tms-invalid-template')
	return rasterTiles(entry, urlTemplate)
}

// Parameters a GetMap tile request sets itself; the catalog's own values are dropped.
const WMS_OVERRIDDEN_PARAMS = new Set([
	'service',
	'request',
	'bbox',
	'width',
	'height',
	'crs',
	'srs',
	'transparent',
])
// Formats a browser can draw (a GeoTIFF elevation grid is data, not an image).
const BROWSER_IMAGE_FORMATS = /^image\/(png|jpe?g|webp|gif)/i

function queryChunks(url: string): { base: string; chunks: string[] } | null {
	const questionMark = url.indexOf('?')
	if (questionMark === -1) return null
	return {
		base: url.slice(0, questionMark),
		chunks: url
			.slice(questionMark + 1)
			.split('&')
			.filter((chunk) => chunk.length > 0),
	}
}

function keyOf(chunk: string): string {
	const equals = chunk.indexOf('=')
	return (equals === -1 ? chunk : chunk.slice(0, equals)).toLowerCase()
}

function paramValue(chunks: string[], key: string): string | undefined {
	const chunk = chunks.find((candidate) => keyOf(candidate) === key)
	if (chunk === undefined) return undefined
	return decodeURIComponent(chunk.slice(chunk.indexOf('=') + 1))
}

// A GetMap request per 256 px tile, in Web Mercator. Only entries announced in
// EPSG:3857 are kept: the generation script reads the capabilities of the
// others and marks those that accept 3857 so (wms-capabilities.ts).
export function convertWms(entry: CatalogSourceEntry): ConversionResult {
	const parsed = queryChunks(entry.url)
	if (!parsed) return unsupported('wms-no-query')
	if (!paramValue(parsed.chunks, 'layers')) return unsupported('wms-missing-layers')
	const format = paramValue(parsed.chunks, 'format') ?? 'image/png'
	if (!BROWSER_IMAGE_FORMATS.test(format)) return unsupported('wms-not-an-image')
	if (entry.crs && entry.crs.toUpperCase() !== 'EPSG:3857') return unsupported('wms-not-3857')

	const version = paramValue(parsed.chunks, 'version') ?? '1.3.0'
	const kept = parsed.chunks.filter((chunk) => !WMS_OVERRIDDEN_PARAMS.has(keyOf(chunk)))
	if (!kept.some((chunk) => keyOf(chunk) === 'version')) kept.push(`VERSION=${version}`)
	if (!kept.some((chunk) => keyOf(chunk) === 'styles')) kept.push('STYLES=')
	if (!kept.some((chunk) => keyOf(chunk) === 'format')) kept.push('FORMAT=image/png')
	// WMS 1.3.0 names the projection CRS, earlier versions SRS.
	const crsKey = version.startsWith('1.3') ? 'CRS' : 'SRS'
	const urlTemplate = `${parsed.base}?SERVICE=WMS&REQUEST=GetMap&${kept.join('&')}&${crsKey}=EPSG:3857&TRANSPARENT=TRUE&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}`
	if (!isValidMapLayerUrlTemplate(urlTemplate)) return unsupported('wms-invalid-template')
	return rasterTiles(entry, urlTemplate)
}

// An ArcGIS MapServer (`export`) or ImageServer (`exportImage`) answers one
// image for a box, which is a tile once the box is the tile's.
export function convertArcgisMapServer(entry: CatalogSourceEntry): ConversionResult {
	const match = /^(https:\/\/.+\/(MapServer|ImageServer))\/?$/i.exec(entry.url.split('?')[0] ?? '')
	if (!match?.[1] || !match[2]) return unsupported('arcgis-not-a-service')
	const operation = match[2].toLowerCase() === 'imageserver' ? 'exportImage' : 'export'
	const urlTemplate = `${match[1]}/${operation}?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png&transparent=true&f=image`
	if (!isValidMapLayerUrlTemplate(urlTemplate)) return unsupported('arcgis-invalid-template')
	return rasterTiles(entry, urlTemplate)
}
