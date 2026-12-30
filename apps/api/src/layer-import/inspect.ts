import {
	LayerImportError,
	type LayerImportInspection,
	type LayerImportUrlSource,
} from '@faufil/domain'

import type { SafeFetcher } from './ssrf'
import { WFS_REQUEST_PARAMS, chooseWfsOutput, parseWfsCapabilities } from './wfs-capabilities'

// What an address says about itself before it is imported: its format, and for a
// WFS the layers it serves. Every request goes through the guarded fetcher.

export const INSPECT_TIMEOUT_MS = 10_000
export const INSPECT_MAX_BYTES = 5 * 1024 * 1024
const limits = { maxBytes: INSPECT_MAX_BYTES, timeoutMs: INSPECT_TIMEOUT_MS }

type AddressFormat = Exclude<LayerImportUrlSource['format'], 'pmtiles'>

// The format an address names by itself, without asking the server.
export function guessFormatFromAddress(url: URL): AddressFormat | null {
	const keys = new Map([...url.searchParams].map(([key, value]) => [key.toLowerCase(), value]))
	const path = url.pathname.toLowerCase()
	if (keys.get('service')?.toLowerCase() === 'wfs' || /(^|\/)wfs(\/|$)/.test(path)) return 'wfs'
	if (/\/(featureserver|mapserver)(\/|$)/.test(path)) return 'arcgis'
	if (path.includes('overpass') || path.includes('interpreter')) return 'overpass'
	if (path.endsWith('.vrt')) return 'vrt'
	if (path.endsWith('.geojson') || path.endsWith('.json')) return 'geojson'
	if (path.endsWith('.gpkg')) return 'geopackage'
	if (path.endsWith('.gpx')) return 'gpx'
	if (path.endsWith('.zip')) return 'archive'
	return null
}

// The GetCapabilities request for an address, whatever service parameters it carries.
export function capabilitiesUrl(url: URL): string {
	const copy = new URL(url)
	for (const key of [...copy.searchParams.keys()]) {
		if (WFS_REQUEST_PARAMS.includes(key.toLowerCase())) {
			copy.searchParams.delete(key)
		}
	}
	copy.searchParams.set('service', 'WFS')
	copy.searchParams.set('request', 'GetCapabilities')
	return copy.toString()
}

async function readCapabilities(fetcher: SafeFetcher, url: URL) {
	const answer = await fetcher.toBuffer({ url: capabilitiesUrl(url) }, limits)
	return parseWfsCapabilities(answer.body.toString('utf8'))
}

// A refused address is the caller's mistake and is told; any other failure only means
// the address could not be inspected, and the caller falls back to manual entry.
function rethrowRefusal(error: unknown): void {
	if (error instanceof LayerImportError && error.code === 'address-refused') throw error
}

export async function inspectAddress(
	fetcher: SafeFetcher,
	address: string,
): Promise<LayerImportInspection> {
	const url = fetcher.parseUrl(address)
	const guessed = guessFormatFromAddress(url)
	if (guessed !== null && guessed !== 'wfs') {
		return { format: guessed, layers: [], outputFormats: [] }
	}
	try {
		const capabilities = await readCapabilities(fetcher, url)
		if (capabilities) {
			return {
				format: 'wfs',
				layers: capabilities.layers.map(({ name, title }) => ({ name, title })),
				outputFormats: capabilities.outputFormats,
			}
		}
	} catch (error) {
		rethrowRefusal(error)
	}
	return { format: guessed, layers: [], outputFormats: [] }
}

// A WFS source with what its server announces filled in: the version, the output format
// (GeoJSON when offered, else GML) and the projection when it can be asked for in WGS84.
// A server whose capabilities cannot be read keeps the source as it came.
export async function resolveWfsSource(
	fetcher: SafeFetcher,
	source: LayerImportUrlSource,
): Promise<LayerImportUrlSource> {
	if (source.format !== 'wfs' || source.version) return source
	let capabilities: Awaited<ReturnType<typeof readCapabilities>> = null
	try {
		capabilities = await readCapabilities(fetcher, fetcher.parseUrl(source.url))
	} catch (error) {
		rethrowRefusal(error)
	}
	if (!capabilities) return source
	const output = chooseWfsOutput(capabilities)
	if (!output) {
		throw new LayerImportError(
			'unsupported-output',
			`Le serveur ne propose ni GeoJSON ni GML (${capabilities.outputFormats.join(', ')}).`,
		)
	}
	const layer = capabilities.layers.find((candidate) => candidate.name === source.typeName)
	// Without a list of its projections the server is asked for WGS84 anyway, as before.
	const takesWgs84 = !layer || layer.srs.length === 0 || layer.srs.includes(4326)
	return {
		...source,
		version: capabilities.version,
		outputFormat: output.outputFormat,
		...(takesWgs84 ? { srsName: 'EPSG:4326' } : {}),
	}
}
