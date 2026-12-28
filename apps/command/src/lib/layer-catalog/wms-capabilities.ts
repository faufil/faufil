// The catalog announces most WMS services in EPSG:4326, while the map asks
// for EPSG:3857 tiles. Many of these services accept both: the snapshot script
// reads each service's capabilities once, checks the requested layer lists
// EPSG:3857 (inherited from its parent layers included), then asks for a real
// tile. Only the script calls this; the app never reads capabilities at runtime.

import type { CatalogSourceEntry } from './convert-types'
import { type SnapshotEntry, buildSnapshotEntry } from './snapshot'

export type WmsRejectionReason =
	| 'wms-no-3857'
	| 'wms-unreachable'
	| 'wms-tile-failed'
	| 'wms-offline'

const WEB_MERCATOR = 'EPSG:3857'

interface CapabilitiesLayer {
	name: string | null
	projections: Set<string>
	parent: CapabilitiesLayer | null
}

// Elements of the capabilities document, namespace prefix dropped. Comments,
// processing instructions and the DOCTYPE (WMS 1.1.1) are skipped.
const XML_TOKEN =
	/<!--[\s\S]*?-->|<![^>]*>|<\?[\s\S]*?\?>|<(\/?)(?:[\w.-]+:)?([\w.-]+)[^>]*?(\/?)>|([^<]+)/g

type OpenElement = { tag: string; layer: CapabilitiesLayer | null }

// Text of a `Name`, `CRS` or `SRS` element sitting directly under a `Layer`.
function readLayerText(stack: OpenElement[], text: string): void {
	const top = stack.at(-1)
	if (!top?.layer || stack.at(-2)?.tag !== 'Layer') return
	const value = text.trim()
	if (top.tag === 'Name') top.layer.name = value
	// WMS 1.3.0 writes CRS, 1.1.1 writes SRS (sometimes several, space separated).
	if (top.tag === 'CRS' || top.tag === 'SRS') {
		for (const code of value.split(/\s+/)) top.layer.projections.add(code.toUpperCase())
	}
}

// A `Layer` opens a new layer; any other element belongs to the enclosing one.
function openElement(stack: OpenElement[], layers: CapabilitiesLayer[], tag: string): void {
	const enclosing = stack.at(-1)?.layer ?? null
	if (tag !== 'Layer') {
		stack.push({ tag, layer: enclosing })
		return
	}
	const layer: CapabilitiesLayer = { name: null, projections: new Set(), parent: enclosing }
	layers.push(layer)
	stack.push({ tag, layer })
}

function parseLayers(xml: string): CapabilitiesLayer[] {
	const layers: CapabilitiesLayer[] = []
	const stack: OpenElement[] = []
	for (const [, closing, tag, selfClosing, text] of xml.matchAll(XML_TOKEN)) {
		if (text !== undefined) readLayerText(stack, text)
		else if (!tag || selfClosing) continue
		else if (closing) stack.pop()
		else openElement(stack, layers, tag)
	}
	return layers
}

function acceptsWebMercator(layer: CapabilitiesLayer): boolean {
	for (let current: CapabilitiesLayer | null = layer; current; current = current.parent) {
		if (current.projections.has(WEB_MERCATOR)) return true
	}
	return false
}

// True when every named layer is in the document and accepts EPSG:3857, its own
// projection or one inherited from a parent layer.
export function layersAcceptWebMercator(capabilitiesXml: string, layerNames: string[]): boolean {
	const layers = parseLayers(capabilitiesXml)
	return layerNames.every((name) => {
		const layer = layers.find((candidate) => candidate.name === name)
		return layer !== undefined && acceptsWebMercator(layer)
	})
}

function queryParams(url: string): Map<string, { raw: string; value: string }> {
	const params = new Map<string, { raw: string; value: string }>()
	const query = url.split('?')[1] ?? ''
	for (const chunk of query.split('&')) {
		if (!chunk) continue
		const equals = chunk.indexOf('=')
		const key = (equals === -1 ? chunk : chunk.slice(0, equals)).toLowerCase()
		const value = equals === -1 ? '' : chunk.slice(equals + 1)
		params.set(key, { raw: chunk, value: decodeURIComponent(value) })
	}
	return params
}

// One GetCapabilities address per service; a MapServer `map=` parameter names
// the service itself, so it is kept.
export function wmsCapabilitiesUrl(entryUrl: string): string {
	const base = entryUrl.split('?')[0] ?? entryUrl
	const params = queryParams(entryUrl)
	const version = params.get('version')?.value || '1.3.0'
	const map = params.get('map')
	return `${base}?SERVICE=WMS&REQUEST=GetCapabilities&VERSION=${version}${map ? `&${map.raw}` : ''}`
}

export function wmsLayerNames(entryUrl: string): string[] {
	const layers = queryParams(entryUrl).get('layers')?.value ?? ''
	return layers.split(',').filter((name) => name.length > 0)
}

const EARTH_RADIUS = 6378137
const SAMPLE_ZOOM = 4

// The EPSG:3857 box of a zoom 4 tile holding the center of the entry's box, so
// the sample tile has a chance to carry data.
export function sampleTileBbox(bbox: [number, number, number, number] | undefined): string {
	const [west, south, east, north] = bbox ?? [-180, -85, 180, 85]
	const lon = (west + east) / 2
	const lat = Math.max(-85, Math.min(85, (south + north) / 2))
	const half = Math.PI * EARTH_RADIUS
	const x = (lon * Math.PI * EARTH_RADIUS) / 180
	const y = EARTH_RADIUS * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
	const size = (2 * half) / 2 ** SAMPLE_ZOOM
	const col = Math.min(2 ** SAMPLE_ZOOM - 1, Math.floor((x + half) / size))
	const row = Math.min(2 ** SAMPLE_ZOOM - 1, Math.floor((half - y) / size))
	const minX = -half + col * size
	const maxY = half - row * size
	return [minX, maxY - size, minX + size, maxY].map((value) => value.toFixed(2)).join(',')
}

// Network access, given by the script (with its timeout) or by the tests.
// `fetchText` throws when the service does not answer; `fetchIsImage` is
// false (or throws) when the tile is not an image.
export interface WmsCheckIo {
	fetchText(url: string): Promise<string>
	fetchIsImage(url: string): Promise<boolean>
}

export interface WmsCheckResult {
	// The catalog, verified entries now announced in EPSG:3857.
	catalog: CatalogSourceEntry[]
	rejected: Record<string, WmsRejectionReason>
	// Entries of the previous snapshot kept because their service did not answer.
	kept: SnapshotEntry[]
}

// A WMS announced in another projection, which would otherwise make it into the
// snapshot: only those are worth a request.
function candidateTileUrl(entry: CatalogSourceEntry): string | null {
	if (entry.type !== 'wms' || !entry.crs || entry.crs.toUpperCase() === WEB_MERCATOR) return null
	const result = buildSnapshotEntry({ ...entry, crs: WEB_MERCATOR })
	if (!result.ok || result.entry.kind !== 'raster-tiles') return null
	return result.entry.draft.urlTemplate.replace('{bbox-epsg-3857}', sampleTileBbox(entry.bbox))
}

async function checkEntry(
	entry: CatalogSourceEntry,
	tileUrl: string,
	capabilities: Promise<string | null>,
	io: WmsCheckIo,
): Promise<'ok' | WmsRejectionReason> {
	const xml = await capabilities
	if (xml === null) return 'wms-unreachable'
	if (!layersAcceptWebMercator(xml, wmsLayerNames(entry.url))) return 'wms-no-3857'
	const isImage = await io.fetchIsImage(tileUrl).catch(() => false)
	return isImage ? 'ok' : 'wms-tile-failed'
}

export async function verifyWmsProjections(
	catalog: CatalogSourceEntry[],
	options: { io: WmsCheckIo; previous: SnapshotEntry[]; offline?: boolean },
): Promise<WmsCheckResult> {
	const previousById = new Map(options.previous.map((entry) => [entry.id, entry]))
	const capabilitiesByUrl = new Map<string, Promise<string | null>>()
	const capabilitiesOf = (url: string) => {
		let pending = capabilitiesByUrl.get(url)
		if (!pending) {
			pending = options.io.fetchText(url).catch(() => null)
			capabilitiesByUrl.set(url, pending)
		}
		return pending
	}

	const outcomes = await Promise.all(
		catalog.map(async (entry) => {
			const tileUrl = candidateTileUrl(entry)
			if (tileUrl === null) return 'untouched' as const
			if (options.offline) return 'wms-offline' as const
			return checkEntry(entry, tileUrl, capabilitiesOf(wmsCapabilitiesUrl(entry.url)), options.io)
		}),
	)

	const result: WmsCheckResult = { catalog: [], rejected: {}, kept: [] }
	catalog.forEach((entry, index) => {
		const outcome = outcomes[index]
		if (outcome === 'untouched') result.catalog.push(entry)
		else if (outcome === 'ok') result.catalog.push({ ...entry, crs: WEB_MERCATOR })
		else {
			// A service down for a day (or not asked, offline) does not remove a layer.
			const previous = previousById.get(entry.id)
			const keepsPrevious = outcome === 'wms-unreachable' || outcome === 'wms-offline'
			if (keepsPrevious && previous) result.kept.push(previous)
			else result.rejected[entry.id] = outcome ?? 'wms-unreachable'
		}
	})
	return result
}
