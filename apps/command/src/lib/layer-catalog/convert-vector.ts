// Catalog types the server reads with GDAL: the entry
// becomes an address the import wizard opens, which then decides between
// Objets de calque and a Calque lié (2 000 objects).

import type { LayerImportUrlSource } from '@faufil/domain'

import type {
	CatalogSourceEntry,
	CatalogVectorSource,
	ConversionResult,
	VectorSourceDraft,
} from './convert-types'
import { deriveSourceLabel } from './source-label'

function unsupported(reason: string): ConversionResult {
	return { kind: 'unsupported', reason }
}

function vectorSource(entry: CatalogSourceEntry, source: CatalogVectorSource): ConversionResult {
	const draft: VectorSourceDraft = {
		sourceLabel: deriveSourceLabel(entry),
		attribution: entry.attribution,
		source,
	}
	return { kind: 'vector-source', draft }
}

// The catalog writes some addresses as GDAL virtual paths; the server only
// downloads plain public https addresses itself.
function plainHttps(url: string): string | null {
	const stripped = url.replace(/^\/vsicurl\//, '')
	return stripped.startsWith('https://') ? stripped : null
}

export function convertGeoJson(entry: CatalogSourceEntry): ConversionResult {
	const url = plainHttps(entry.url)
	if (!url) return unsupported('geojson-not-https')
	return vectorSource(entry, { format: 'geojson', url })
}

// The feature type travels in the address (TYPENAMES or TYPENAME); the wizard
// asks it apart, so it is moved out of the query string.
export function convertWfs(entry: CatalogSourceEntry): ConversionResult {
	const url = plainHttps(entry.url)
	if (!url) return unsupported('wfs-not-https')
	const parsed = new URL(url)
	let typeName: string | null = null
	for (const key of [...parsed.searchParams.keys()]) {
		if (['typenames', 'typename'].includes(key.toLowerCase())) {
			typeName = parsed.searchParams.get(key)
			parsed.searchParams.delete(key)
		}
	}
	if (!typeName) return unsupported('wfs-no-type-name')
	return vectorSource(entry, { format: 'wfs', url: parsed.toString(), typeName })
}

// `key=value|key=value|key`: the objects carrying any of these tags.
const OVERPASS_FILTER = /^[A-Za-z0-9_:]+(=[A-Za-z0-9_:-]+)?(\|[A-Za-z0-9_:]+(=[A-Za-z0-9_:-]+)?)*$/

export function convertOverpass(entry: CatalogSourceEntry): ConversionResult {
	if (!OVERPASS_FILTER.test(entry.url)) return unsupported('overpass-invalid-filter')
	return vectorSource(entry, { format: 'overpass', filter: entry.url })
}

// A FeatureServer or MapServer layer (`…/FeatureServer/0`): its `query`
// endpoint pages GeoJSON out, whichever of the two serves it.
export function convertArcgisFeatureServer(entry: CatalogSourceEntry): ConversionResult {
	const url = plainHttps(entry.url)
	if (!url || !/\/(FeatureServer|MapServer)\/\d+\/?$/i.test(url)) {
		return unsupported('arcgis-not-a-layer')
	}
	return vectorSource(entry, { format: 'arcgis', url })
}

// The `fgb` rows are GeoPackages (one file per country, one layer per level).
export function convertGeoPackage(entry: CatalogSourceEntry): ConversionResult {
	const url = plainHttps(entry.url)
	if (!url || !/\.gpkg$/i.test(new URL(url).pathname)) return unsupported('geopackage-not-gpkg')
	return vectorSource(entry, {
		format: 'geopackage',
		url,
		...(entry.layer ? { layer: entry.layer } : {}),
	})
}

// A zip holding a shapefile or a GeoPackage.
export function convertArchive(entry: CatalogSourceEntry): ConversionResult {
	const url = plainHttps(entry.url)
	if (!url || !/\.zip$/i.test(new URL(url).pathname)) return unsupported('archive-not-zip')
	return vectorSource(entry, {
		format: 'archive',
		url,
		...(entry.layer ? { layer: entry.layer } : {}),
	})
}

// ---------------------------------------------------------------------------
// Overpass: the catalog gives tags, the server needs a query over a box.

export const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter'

export interface OverpassBox {
	west: number
	south: number
	east: number
	north: number
}

function tagSelector(tag: string): string {
	const [key, value] = tag.split('=')
	return value === undefined ? `["${key}"]` : `["${key}"="${value}"]`
}

// XML output (GDAL's OpenStreetMap driver does not read Overpass JSON), ways
// and relations with their nodes so lines and polygons come out whole.
export function overpassQuery(filter: string, box: OverpassBox): string {
	const bbox = [box.south, box.west, box.north, box.east].map((n) => n.toFixed(6)).join(',')
	const selectors = filter
		.split('|')
		.map((tag) => `  nwr${tagSelector(tag)}(${bbox});`)
		.join('\n')
	return `[timeout:180];\n(\n${selectors}\n);\nout body;\n>;\nout skel qt;`
}

// The address the import wizard reads for a catalog entry. An Overpass entry
// needs the Operation's Périmètre (worldwide tags would bring the planet), so
// it has none without one.
export function importSourceOf(
	source: CatalogVectorSource,
	perimeter: OverpassBox | null | undefined,
): LayerImportUrlSource | null {
	if (source.format !== 'overpass') return source
	if (!perimeter) return null
	return {
		url: OVERPASS_ENDPOINT,
		format: 'overpass',
		query: overpassQuery(source.filter, perimeter),
	}
}
