import { z } from 'zod'

// « Exports de masse » — the pieces of an Operation's zip export, written
// chunk by chunk (a header, rows, a footer) so that a million positions never sit in
// memory together. Pure string builders, no library: GPX and KML are plain XML.

export const operationExportDataSchema = z.enum([
	'traces',
	'poi',
	'zones',
	'positions',
	'affectations',
	'depeches',
])
export type OperationExportData = z.infer<typeof operationExportDataSchema>

// `?data=traces,poi&names=1`. At least one known item; duplicates collapse.
export const operationExportQuerySchema = z.object({
	data: z
		.string()
		.transform((value) => value.split(',').filter((item) => item !== ''))
		.pipe(z.array(operationExportDataSchema).min(1))
		.transform((items) => [...new Set(items)]),
	names: z
		.enum(['0', '1'])
		.optional()
		.transform((value) => value === '1'),
})

// CSV writing lives in csv-write.ts; re-exported here for the zip export's callers.
export { CSV_BOM, csvRow, csvText } from './csv-write'

// --- XML ------------------------------------------------------------------------------

export function xmlEscape(value: string): string {
	return (
		value
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&apos;')
			// XML 1.0 refuses control characters other than tab and line breaks.
			.replace(/(?![\t\n\r])\p{Cc}/gu, '')
	)
}

export interface TrackPoint {
	lat: number
	lon: number
	// UTC ISO 8601, as written in the file.
	time: string
}

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>\n'

// GPX 1.1, one `<trk>` per Moyen.
export function gpxHeader(trackName: string): string {
	return `${XML_DECLARATION}<gpx version="1.1" creator="Faufil" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${xmlEscape(trackName)}</name><trkseg>\n`
}

export function gpxPoints(points: TrackPoint[]): string {
	return points
		.map((p) => `<trkpt lat="${p.lat}" lon="${p.lon}"><time>${p.time}</time></trkpt>\n`)
		.join('')
}

export const GPX_FOOTER = '</trkseg></trk>\n</gpx>\n'

export function kmlHeader(documentName: string): string {
	return `${XML_DECLARATION}<kml xmlns="http://www.opengis.net/kml/2.2"><Document>\n<name>${xmlEscape(documentName)}</name>\n`
}

export const KML_FOOTER = '</Document></kml>\n'

export function kmlDocument(documentName: string, placemarks: string[]): string {
	return kmlHeader(documentName) + placemarks.join('') + KML_FOOTER
}

export type ExportProperties = Record<string, string | number | boolean | null>

function kmlExtendedData(properties: ExportProperties): string {
	const data = Object.entries(properties)
		.map(
			([key, value]) =>
				`<Data name="${xmlEscape(key)}"><value>${xmlEscape(String(value ?? ''))}</value></Data>`,
		)
		.join('')
	return `<ExtendedData>${data}</ExtendedData>`
}

export function kmlPointPlacemark(
	name: string,
	properties: ExportProperties,
	point: { lat: number; lon: number },
): string {
	return `<Placemark><name>${xmlEscape(name)}</name>${kmlExtendedData(properties)}<Point><coordinates>${point.lon},${point.lat}</coordinates></Point></Placemark>\n`
}

// A GeoJSON Polygon: the first ring is the outer boundary, the others are holes.
export function kmlPolygonPlacemark(
	name: string,
	properties: ExportProperties,
	rings: number[][][],
): string {
	const ring = (coords: number[][]) =>
		`<LinearRing><coordinates>${coords.map(([lon, lat]) => `${lon},${lat}`).join(' ')}</coordinates></LinearRing>`
	const [outer = [], ...holes] = rings
	const inner = holes.map((hole) => `<innerBoundaryIs>${ring(hole)}</innerBoundaryIs>`).join('')
	return `<Placemark><name>${xmlEscape(name)}</name>${kmlExtendedData(properties)}<Polygon><outerBoundaryIs>${ring(outer)}</outerBoundaryIs>${inner}</Polygon></Placemark>\n`
}

// --- GeoJSON ---------------------------------------------------------------------------

export const GEOJSON_HEADER = '{"type":"FeatureCollection","features":[\n'
export const GEOJSON_FOOTER = '\n]}\n'

// Every feature but the first of a file is preceded by a comma.
function featureSeparator(index: number): string {
	return index === 0 ? '' : ',\n'
}

export interface ExportFeature {
	geometry: { type: string; coordinates: unknown }
	properties: ExportProperties
}

// A whole FeatureCollection, for the files small enough to write at once (POI, Zones).
export function geoJsonCollection(features: ExportFeature[]): string {
	const body = features.map(
		(feature, index) =>
			`${featureSeparator(index)}${JSON.stringify({ type: 'Feature', ...feature })}`,
	)
	return GEOJSON_HEADER + body.join('') + GEOJSON_FOOTER
}

// A trace is one LineString per Moyen, written in pieces: the feature opens, its
// coordinates follow in batches, and the properties (which hold the last time seen)
// close it.
export function geoJsonLineStart(index: number): string {
	return `${featureSeparator(index)}{"type":"Feature","geometry":{"type":"LineString","coordinates":[`
}

export function geoJsonLineCoordinates(points: TrackPoint[], first: boolean): string {
	return `${first ? '' : ','}${points.map((p) => `[${p.lon},${p.lat}]`).join(',')}`
}

export function geoJsonLineEnd(properties: ExportProperties): string {
	return `]},"properties":${JSON.stringify(properties)}}`
}

// --- File names --------------------------------------------------------------------------

// No accents, no character a file system refuses, never empty.
export function safeFileName(name: string): string {
	const ascii = name
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(/[^A-Za-z0-9._-]+/g, '-')
		.replace(/^[-.]+|-+$/g, '')
		.slice(0, 80)
	return ascii === '' ? 'sans-nom' : ascii
}

// Two Moyens with the same name get `-2`, `-3`… in call order.
// Compared without case, for case-insensitive file systems.
export function uniqueFileNamer(): (name: string) => string {
	const taken = new Set<string>()
	return (name) => {
		const base = safeFileName(name)
		let candidate = base
		for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${base}-${n}`
		taken.add(candidate.toLowerCase())
		return candidate
	}
}
