import { z } from 'zod'

// /§3 — reading and converting vector sources on the server
// (GDAL). Pure shapes and rules only; the sub-processes, the download guard and
// the persistence live in apps/api.

// Below this many objects a source becomes Objets de calque (rows); at or above
// it, a Calque lié backed by a PMTiles file.
export const LAYER_IMPORT_FEATURE_THRESHOLD = 2000

export const layerImportFormatSchema = z.enum([
	'geojson',
	'kml',
	'geopackage',
	'shapefile',
	'gpx',
	'wfs',
	'overpass',
	'arcgis',
	'vrt',
	// What a WFS 1.0/1.1 server without GeoJSON answers; read by GDAL, never chosen by hand.
	'gml',
	// A zip by address, read as the shapefile or the GeoPackage it holds.
	'archive',
	// A vector PMTiles by address, copied as is into a Calque lié (no GDAL).
	'pmtiles',
])
export type LayerImportFormat = z.infer<typeof layerImportFormatSchema>

// What an upload can be (the format is read from the file name).
export const LAYER_IMPORT_FILE_FORMATS = [
	'geojson',
	'kml',
	'gpx',
	'geopackage',
	'shapefile',
] as const

export function layerImportFormatFromFileName(name: string): LayerImportFormat | null {
	const lower = name.toLowerCase()
	if (lower.endsWith('.geojson') || lower.endsWith('.json')) return 'geojson'
	if (lower.endsWith('.kml')) return 'kml'
	if (lower.endsWith('.gpx')) return 'gpx'
	if (lower.endsWith('.gpkg')) return 'geopackage'
	if (lower.endsWith('.zip')) return 'shapefile'
	return null
}

// The address of a source, plus what its format needs to be asked for: the
// feature type of a WFS, the query of an Overpass endpoint.
// A GeoPackage or a zip is also read by address (layer catalog).
export const layerImportUrlSourceSchema = z
	.object({
		url: z.string().trim().min(1).max(2000),
		format: layerImportFormatSchema.exclude(['kml', 'shapefile', 'gml']),
		typeName: z.string().trim().min(1).max(200).optional(),
		// The one layer to read in a file holding several (a GeoPackage level).
		layer: z.string().trim().min(1).max(200).optional(),
		// WFS only: what the server announced, kept with the source to refresh a Calque lié.
		version: z.enum(['1.0.0', '1.1.0', '2.0.0']).optional(),
		outputFormat: z.string().trim().min(1).max(100).optional(),
		srsName: z.string().trim().min(1).max(50).optional(),
		query: z.string().trim().min(1).max(10_000).optional(),
	})
	.superRefine((value, ctx) => {
		if (value.format === 'wfs' && !value.typeName) {
			ctx.addIssue({ code: 'custom', path: ['typeName'], message: 'type-name-required' })
		}
		if (value.format === 'overpass' && !value.query) {
			ctx.addIssue({ code: 'custom', path: ['query'], message: 'query-required' })
		}
		if (value.format === 'pmtiles' && !value.layer) {
			ctx.addIssue({ code: 'custom', path: ['layer'], message: 'layer-required' })
		}
	})
export type LayerImportUrlSource = z.infer<typeof layerImportUrlSourceSchema>

// What the inspection of an address finds: its format when it can be told, and for a
// WFS the layers it serves and the output formats its GetFeature offers.
export const layerImportInspectionSchema = z.object({
	format: layerImportFormatSchema.exclude(['kml', 'shapefile', 'gml', 'pmtiles']).nullable(),
	layers: z.array(z.object({ name: z.string(), title: z.string() })),
	outputFormats: z.array(z.string()),
})
export type LayerImportInspection = z.infer<typeof layerImportInspectionSchema>

// ---------------------------------------------------------------------------
// Typed failures

export const layerImportErrorCodeSchema = z.enum([
	// The file or response could not be read by GDAL.
	'unreadable',
	// A layer carries geometries but no coordinate system GDAL can place.
	'unknown-projection',
	// Not one usable geometry (the count of valid ones comes with the error).
	'invalid-geometries',
	// The source did not answer, or the conversion ran past its limit.
	'timeout',
	// The address is not a public http(s) one, or a redirect led somewhere else.
	'address-refused',
	// More data than the server accepts to download or read.
	'too-large',
	// The staged source is gone (expired) or never existed.
	'stage-expired',
	// A conversion is already running for this Calque.
	'busy',
	'unsupported-format',
	// The address of a source did not answer, or answered with an error status.
	'unreachable',
	// The server does not know the layer asked for; the message keeps its own words.
	'unknown-layer',
	// The server offers no WFS version or output format we can read.
	'unsupported-output',
	// The server answered with nothing.
	'empty-response',
	// The trial's storage would go past its limit (room left and size asked come along).
	'storage-limit',
])
export type LayerImportErrorCode = z.infer<typeof layerImportErrorCodeSchema>

export class LayerImportError extends Error {
	constructor(
		readonly code: LayerImportErrorCode,
		message: string,
		readonly details: {
			validCount?: number
			invalidCount?: number
			remainingBytes?: number
			requestedBytes?: number
		} = {},
	) {
		super(message)
		this.name = 'LayerImportError'
	}
}

// ---------------------------------------------------------------------------
// Summary

export const layerImportExtentSchema = z.tuple([z.number(), z.number(), z.number(), z.number()])

export const layerImportSummarySchema = z.object({
	format: layerImportFormatSchema,
	// Objets the source would give once multi-part geometries are split.
	featureCount: z.number().int().nonnegative(),
	byGeometry: z.object({
		point: z.number().int().nonnegative(),
		line: z.number().int().nonnegative(),
		polygon: z.number().int().nonnegative(),
	}),
	validCount: z.number().int().nonnegative(),
	invalidCount: z.number().int().nonnegative(),
	// Attribute names found (capped), the first ones.
	attributes: z.array(z.string()),
	// What GDAL recognised, e.g. « RGF93 v1 / Lambert-93 » and 2154.
	crs: z.object({ name: z.string(), epsg: z.number().int().nullable() }),
	// West, south, east, north in WGS84; null when there is no geometry.
	extent: layerImportExtentSchema.nullable(),
	// Objets inside the Operation's Périmètre; null when it has none.
	inPerimeterCount: z.number().int().nonnegative().nullable(),
	layerNames: z.array(z.string()),
	// true = the source goes to a Calque lié, false = it becomes Objets.
	asLinkedLayer: z.boolean(),
	// The size of a file copied as is (PMTiles); absent for a source GDAL reads.
	sizeBytes: z.number().int().nonnegative().optional(),
})
export type LayerImportSummary = z.infer<typeof layerImportSummarySchema>

export const layerLinkStatusSchema = z.enum(['running', 'ready', 'failed'])
export type LayerLinkStatus = z.infer<typeof layerLinkStatusSchema>

// A Calque lié as the App PC reads it.
export const layerLinkSchema = z.object({
	layerId: z.string().uuid(),
	operationId: z.string().uuid(),
	sourceKind: z.enum(['file', 'url']),
	sourceFormat: z.string(),
	sourceUrl: z.string().nullable(),
	originalName: z.string(),
	sizeBytes: z.number().int().nonnegative(),
	featureCount: z.number().int().nonnegative(),
	perimeterOnly: z.boolean(),
	// Steps of each number attribute; null for a link converted before.
	numberSteps: z
		.record(z.record(z.object({ breaks: z.array(z.number()), counts: z.array(z.number()) })))
		.nullable(),
	status: layerLinkStatusSchema,
	errorMessage: z.string().nullable(),
	refreshedAt: z.date().nullable(),
	createdAt: z.date(),
})
export type LayerLink = z.infer<typeof layerLinkSchema>

// ---------------------------------------------------------------------------
// Objet de calque from a GeoJSON feature

export const NAME_ATTRIBUTE_KEYS = ['name', 'nom', 'title', 'titre', 'label', 'libelle', 'libellé']

// The attribute an imported Objet takes its name from, matched case-insensitively.
export function pickFeatureName(properties: Record<string, string>): string {
	for (const wanted of NAME_ATTRIBUTE_KEYS) {
		for (const [key, value] of Object.entries(properties)) {
			if (key.toLowerCase() === wanted && value.trim() !== '') return value.trim().slice(0, 200)
		}
	}
	return ''
}

const MAX_PROPERTIES = 100
const MAX_KEY_LENGTH = 100
const MAX_VALUE_LENGTH = 1000

// GeoJSON properties → the free key → text value attributes of an Objet
// (null dropped, nested values as JSON, keys/values clipped to the caps).
export function toLayerProperties(raw: unknown): Record<string, string> {
	if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
	const out: Record<string, string> = {}
	for (const [key, value] of Object.entries(raw)) {
		if (Object.keys(out).length >= MAX_PROPERTIES) break
		if (value === null || value === undefined || key === '') continue
		const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
		out[key.slice(0, MAX_KEY_LENGTH)] = text.slice(0, MAX_VALUE_LENGTH)
	}
	return out
}
