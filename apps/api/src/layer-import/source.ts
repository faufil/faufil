import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { LayerImportError, type LayerImportFormat, type LayerImportUrlSource } from '@faufil/domain'

import { fetchPackagedSource } from './fetch-packaged'
import { fetchPmtiles } from './pmtiles-copy'
import type { SafeFetcher } from './ssrf'
import { fetchVrt } from './vrt-source'
import { isJsonOutput } from './wfs-capabilities'
import { checkWfsAnswer, wfsRequestUrl } from './wfs-request'

// Turns the address of a source into a local file GDAL can
// read. GDAL itself never opens a remote address: every byte comes through the
// guarded fetcher, so the outgoing-call rules hold for every format.

export const MAX_DOWNLOAD_BYTES = 200 * 1024 * 1024
export const DOWNLOAD_TIMEOUT_MS = 120_000
const ARCGIS_PAGE_SIZE = 1000
const ARCGIS_MAX_FEATURES = 250_000

export interface FetchedSource {
	// The file GDAL reads, and the format to force on it.
	path: string
	format: LayerImportFormat
	sizeBytes: number
	layer?: string
}

const limits = { maxBytes: MAX_DOWNLOAD_BYTES, timeoutMs: DOWNLOAD_TIMEOUT_MS }

async function fetchArcgis(
	fetcher: SafeFetcher,
	source: LayerImportUrlSource,
	destination: string,
): Promise<number> {
	const features: unknown[] = []
	let received = 0
	for (let offset = 0; features.length < ARCGIS_MAX_FEATURES; offset += ARCGIS_PAGE_SIZE) {
		const url = fetcher.parseUrl(source.url)
		url.pathname = `${url.pathname.replace(/\/+$/, '')}/query`
		url.search = ''
		url.searchParams.set('where', '1=1')
		url.searchParams.set('outFields', '*')
		url.searchParams.set('returnGeometry', 'true')
		url.searchParams.set('outSR', '4326')
		url.searchParams.set('f', 'geojson')
		url.searchParams.set('resultOffset', String(offset))
		url.searchParams.set('resultRecordCount', String(ARCGIS_PAGE_SIZE))
		const page = await fetcher.toBuffer(
			{ url: url.toString() },
			{ ...limits, maxBytes: MAX_DOWNLOAD_BYTES - received },
		)
		received += page.bytes
		let parsed: { features?: unknown[]; error?: unknown; exceededTransferLimit?: boolean }
		try {
			parsed = JSON.parse(page.body.toString('utf8'))
		} catch {
			throw new LayerImportError('unreadable', 'Le service ArcGIS n’a pas renvoyé de GeoJSON.')
		}
		if (parsed.error || !Array.isArray(parsed.features)) {
			throw new LayerImportError('unreadable', 'Le service ArcGIS a refusé la requête.')
		}
		features.push(...parsed.features)
		if (parsed.features.length === 0 || parsed.exceededTransferLimit !== true) break
	}
	if (features.length >= ARCGIS_MAX_FEATURES) {
		throw new LayerImportError('too-large', 'Le service ArcGIS renvoie trop d’objets.')
	}
	await writeFile(destination, JSON.stringify({ type: 'FeatureCollection', features }))
	return received
}

export async function fetchUrlSource(
	fetcher: SafeFetcher,
	source: LayerImportUrlSource,
	directory: string,
): Promise<FetchedSource> {
	switch (source.format) {
		case 'geojson':
		case 'gpx': {
			const path = join(directory, `source.${source.format}`)
			const result = await fetcher.toFile({ url: source.url }, path, limits)
			return { path, format: source.format, sizeBytes: result.bytes }
		}
		case 'wfs': {
			const json = isJsonOutput(source.outputFormat)
			const path = join(directory, json ? 'source.geojson' : 'source.gml')
			const result = await fetcher.toFile({ url: wfsRequestUrl(fetcher, source) }, path, limits)
			await checkWfsAnswer(path)
			return { path, format: json ? 'geojson' : 'gml', sizeBytes: result.bytes }
		}
		case 'overpass': {
			const query = source.query ?? ''
			// GDAL reads Overpass's default XML output, not its JSON one.
			if (/\[\s*out\s*:\s*json\s*\]/i.test(query)) {
				throw new LayerImportError(
					'unsupported-format',
					'La requête Overpass doit produire du XML (retirez [out:json]).',
				)
			}
			const path = join(directory, 'source.osm')
			const result = await fetcher.toFile(
				{
					url: source.url,
					method: 'POST',
					headers: { 'content-type': 'application/x-www-form-urlencoded' },
					body: `data=${encodeURIComponent(query)}`,
				},
				path,
				limits,
			)
			return { path, format: 'overpass', sizeBytes: result.bytes }
		}
		case 'arcgis': {
			const path = join(directory, 'source.geojson')
			const bytes = await fetchArcgis(fetcher, source, path)
			return { path, format: 'geojson', sizeBytes: bytes }
		}
		case 'vrt': {
			const { path, bytes } = await fetchVrt(fetcher, source, directory, limits)
			return { path, format: 'vrt', sizeBytes: bytes }
		}
		case 'geopackage':
		case 'archive':
			return fetchPackagedSource(fetcher, source, directory, limits)
		case 'pmtiles':
			return fetchPmtiles(fetcher, source, directory, limits)
	}
}

// What a stored link keeps to replay a fetch.
export function urlSourceOptions(source: LayerImportUrlSource): Record<string, string> {
	const options: Record<string, string> = {}
	if (source.typeName) options.typeName = source.typeName
	if (source.query) options.query = source.query
	if (source.version) options.version = source.version
	if (source.outputFormat) options.outputFormat = source.outputFormat
	if (source.srsName) options.srsName = source.srsName
	if (source.layer) options.layer = source.layer
	return options
}
