import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { LayerImportError, type LayerImportUrlSource } from '@faufil/domain'

import type { FetchLimits, SafeFetcher } from './ssrf'
import { type XmlElement, XmlRefused, escapeXml, parseStrictXml } from './strict-xml'

// A VRT only describes where its data is. Its text is
// never handed to GDAL: it is read, checked against a closed list of elements and
// attributes, and a new VRT is written from the values read. Each source must be a
// public http(s) address of a plain data file; it is downloaded through the guarded
// fetcher and opened through its driver's prefix (`CSV:`, `GeoJSON:`, `GPKG:`), so a
// downloaded file that is itself a VRT or a GML is never read as one.

const VRT_MAX_BYTES = 1024 * 1024
const MAX_VRT_LAYERS = 20

// What a VRT may pull in, and the GDAL driver forced on it. KML has no prefix to force
// its driver, so it is not read through a VRT.
const SOURCE_DRIVERS: Record<string, string> = {
	csv: 'CSV',
	tsv: 'CSV',
	txt: 'CSV',
	geojson: 'GeoJSON',
	json: 'GeoJSON',
	gpkg: 'GPKG',
}

// A CRS from a closed list: a code (`EPSG:2154`), an OGC URN, a datum name, or a PROJ
// string whose keys and projection are all known. GDAL also takes a file name, an address
// or a WKT there, and PROJ opens any file a string or a WKT names (`+nadgrids=`, `+init=`,
// `+proj=tinshift +file=`, `+proj=defmodel +model=`, WKT `PARAMETERFILE`, `EXTENSION`),
// even relative to the API's folder: anything else is refused, WKT included.
const CRS_CODE = /^[A-Za-z]+:[A-Za-z0-9_]+$/
const CRS_URN = /^urn:ogc:def:crs:[A-Za-z]+:[0-9.]*:[A-Za-z0-9_]+$/i
const CRS_DATUM_NAME = /^(WGS84|WGS72|NAD27|NAD83)$/i
const PROJ_KEYS = new Set(
	'proj datum ellps towgs84 lat_0 lon_0 lat_1 lat_2 lat_ts x_0 y_0 k k_0 zone south units a b rf R pm axis alpha gamma lonc no_defs no_uoff type wktext over'.split(
		' ',
	),
)
const PROJ_PROJECTIONS = new Set(
	'longlat latlong lonlat latlon geocent utm tmerc etmerc merc webmerc lcc stere sterea ups laea aea eqc omerc somerc cass poly bonne eqdc moll robin sinu ortho gnom krovak'.split(
		' ',
	),
)
const PROJ_VALUE = /^[A-Za-z0-9_.+-]+(,[A-Za-z0-9_.+-]+)*$/

function isProjString(value: string): boolean {
	const parameters = value.split(/\s+/)
	return parameters.every((parameter) => {
		const match = /^\+([A-Za-z_0-9]+)(?:=(.*))?$/.exec(parameter)
		if (!match?.[1] || !PROJ_KEYS.has(match[1])) return false
		const parameterValue = match[2]
		if (parameterValue === undefined) return true
		if (match[1] === 'proj') return PROJ_PROJECTIONS.has(parameterValue)
		return PROJ_VALUE.test(parameterValue)
	})
}

function isCrsValue(value: string): boolean {
	return (
		CRS_CODE.test(value) ||
		CRS_URN.test(value) ||
		CRS_DATUM_NAME.test(value) ||
		(value.startsWith('+') && isProjString(value))
	)
}

interface ChildRule {
	attributes: readonly string[]
	// The element holds a value as text; otherwise its text must be blank.
	hasValue: boolean
	repeat: boolean
	checkValue?: (value: string) => boolean
	checkAttributes?: (attributes: Map<string, string>) => boolean
}

const GEOMETRY_ENCODINGS = new Set(['PointFromColumns', 'WKT', 'WKB', 'shape'])

const LAYER_CHILDREN: Record<string, ChildRule> = {
	// relativeToVRT and shared are accepted but not written back: the new VRT names a local file.
	SrcDataSource: { attributes: ['relativeToVRT', 'shared'], hasValue: true, repeat: false },
	SrcLayer: { attributes: [], hasValue: true, repeat: false },
	GeometryType: {
		attributes: [],
		hasValue: true,
		repeat: false,
		checkValue: (value) => /^wkb[A-Za-z0-9]+$/.test(value),
	},
	LayerSRS: { attributes: [], hasValue: true, repeat: false, checkValue: isCrsValue },
	GeometryField: {
		attributes: ['encoding', 'field', 'x', 'y', 'z', 'm', 'name', 'reportSrcColumn'],
		hasValue: false,
		repeat: true,
		checkAttributes: (attributes) => GEOMETRY_ENCODINGS.has(attributes.get('encoding') ?? 'WKT'),
	},
	Field: {
		attributes: ['name', 'type', 'subtype', 'width', 'precision', 'src', 'nullable'],
		hasValue: false,
		repeat: true,
	},
}
const VRT_UNREADABLE = 'Ce VRT n’est pas lisible.'

function refuse(message: string): never {
	throw new LayerImportError('unsupported-format', message)
}

function refuseElement(name: string | undefined): never {
	refuse(`Élément « ${name ?? ''} » refusé dans ce VRT.`)
}

function hasValidValue(rule: ChildRule, value: string): boolean {
	if (!rule.hasValue) return value === ''
	return value !== '' && (rule.checkValue?.(value) ?? true)
}

function checkAttributes(element: XmlElement, allowed: readonly string[]) {
	for (const name of element.attributes.keys()) {
		if (!allowed.includes(name)) refuse(`Attribut « ${name} » refusé dans ce VRT.`)
	}
}

function checkChild(child: XmlElement, seen: Set<string>) {
	const rule = LAYER_CHILDREN[child.name]
	if (!rule) refuseElement(child.name)
	if (!rule.repeat && seen.has(child.name)) refuse(VRT_UNREADABLE)
	seen.add(child.name)
	checkAttributes(child, rule.attributes)
	if (child.children.length > 0) refuseElement(child.children[0]?.name)
	if (!hasValidValue(rule, child.text.trim())) refuse(VRT_UNREADABLE)
	if (rule.checkAttributes && !rule.checkAttributes(child.attributes)) refuse(VRT_UNREADABLE)
}

// A layer of the VRT, checked: its source address and the elements to write back.
interface VrtLayer {
	name: string
	source: string
	children: XmlElement[]
}

function readLayer(layer: XmlElement): VrtLayer {
	if (layer.name !== 'OGRVRTLayer') refuseElement(layer.name)
	checkAttributes(layer, ['name'])
	const name = layer.attributes.get('name')
	if (!name || layer.text.trim() !== '') refuse(VRT_UNREADABLE)
	const seen = new Set<string>()
	for (const child of layer.children) checkChild(child, seen)
	const source = layer.children.find((child) => child.name === 'SrcDataSource')
	if (!source) refuse('Une couche du VRT n’a pas de source.')
	return {
		name,
		source: source.text.trim(),
		children: layer.children.filter((child) => child !== source),
	}
}

function readVrt(text: string): VrtLayer[] {
	let root: XmlElement
	try {
		root = parseStrictXml(text)
	} catch (error) {
		if (error instanceof XmlRefused) refuse(VRT_UNREADABLE)
		throw error
	}
	if (root.name !== 'OGRVRTDataSource' || root.attributes.size > 0 || root.text.trim() !== '') {
		refuse(VRT_UNREADABLE)
	}
	if (root.children.length === 0) refuse('Ce VRT ne référence aucune source distante.')
	if (root.children.length > MAX_VRT_LAYERS) {
		throw new LayerImportError('too-large', 'Ce VRT référence trop de sources.')
	}
	return root.children.map(readLayer)
}

function writeElement(element: XmlElement): string {
	const attributes = [...element.attributes]
		.map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
		.join('')
	const text = element.text.trim()
	return text === ''
		? `<${element.name}${attributes}/>`
		: `<${element.name}${attributes}>${escapeXml(text)}</${element.name}>`
}

// The new VRT, each layer reading the local file its source was downloaded to.
function writeVrt(layers: VrtLayer[], localSources: Map<string, string>): string {
	const body = layers
		.map((layer) => {
			const source = localSources.get(layer.source)
			if (!source) throw new Error(`no local copy of ${layer.source}`)
			const children = layer.children.map(writeElement).join('')
			return `<OGRVRTLayer name="${escapeXml(layer.name)}"><SrcDataSource>${escapeXml(source)}</SrcDataSource>${children}</OGRVRTLayer>`
		})
		.join('')
	return `<OGRVRTDataSource>${body}</OGRVRTDataSource>\n`
}

function extensionOf(url: URL): string | null {
	const match = /\.([a-z0-9]{1,8})$/i.exec(url.pathname)
	return match?.[1] ? match[1].toLowerCase() : null
}

export async function fetchVrt(
	fetcher: SafeFetcher,
	source: LayerImportUrlSource,
	directory: string,
	limits: FetchLimits,
): Promise<{ path: string; bytes: number }> {
	const vrt = await fetcher.toBuffer({ url: source.url }, { ...limits, maxBytes: VRT_MAX_BYTES })
	const layers = readVrt(vrt.body.toString('utf8'))
	let bytes = vrt.bytes
	const localSources = new Map<string, string>()
	for (const layer of layers) {
		if (localSources.has(layer.source)) continue
		const url = fetcher.parseUrl(layer.source)
		const driver = SOURCE_DRIVERS[extensionOf(url) ?? '']
		if (!driver) refuse('Une source du VRT n’est pas un fichier de données reconnu.')
		// The file keeps its own name: an OGR VRT finds a CSV's layer by the file's base name.
		const sourceDirectory = join(directory, `vrt-source-${localSources.size}`)
		await mkdir(sourceDirectory)
		const baseName = (url.pathname.split('/').pop() ?? '').replace(/[^A-Za-z0-9._-]/g, '_')
		const local = join(sourceDirectory, baseName)
		const result = await fetcher.toFile({ url: url.toString() }, local, {
			...limits,
			maxBytes: Math.max(1, limits.maxBytes - bytes),
		})
		bytes += result.bytes
		localSources.set(layer.source, `${driver}:${local}`)
	}
	const path = join(directory, 'source.vrt')
	await writeFile(path, writeVrt(layers, localSources))
	return { path, bytes }
}
