// Shapes shared by the catalog converters, the snapshot and the search.

// The subset of the published catalog.json entry (packages/registry/src/build.ts
// upstream) the converters and the snapshot read.
export interface CatalogSourceEntry {
	id: string
	name: string
	description?: string
	i18n?: Record<string, { name?: string; description?: string }>
	type: string
	category: string
	url: string
	crs?: string
	country_iso?: string | null
	bbox?: [number, number, number, number]
	tags?: string[]
	license: string
	attribution: string
	// The layer to read in a multi-layer file (a GeoPackage level, a PMTiles layer).
	layer?: string | null
	// Image explaining the layer's colors, when the source publishes one.
	legend_url?: string | null
	priority?: number
	time?: unknown
}

// What a `raster-tiles` suggestion fills in the dialog (the `name` comes from
// the entry's localized names, see snapshot.ts).
export interface RasterTilesDraft {
	sourceLabel: string
	urlTemplate: string
	attribution: string
	// Absent when the entry has no usable legend (keeps the snapshot small).
	legendUrl?: string
}

// What the import wizard is opened with for a source the server reads.
// An Overpass entry carries tags only: the query is built over the Operation's
// Périmètre when the entry is added (convert-vector.ts, overpassQuery).
export type CatalogVectorSource =
	| { format: 'geojson' | 'arcgis'; url: string }
	| { format: 'geopackage' | 'archive'; url: string; layer?: string }
	// Copied as is into a Calque lié; the layer the map draws is required.
	| { format: 'pmtiles'; url: string; layer: string }
	| { format: 'wfs'; url: string; typeName: string }
	| { format: 'overpass'; filter: string }

export interface VectorSourceDraft {
	sourceLabel: string
	attribution: string
	source: CatalogVectorSource
}

export type ConversionResult =
	| { kind: 'raster-tiles'; draft: RasterTilesDraft }
	| { kind: 'vector-source'; draft: VectorSourceDraft }
	| { kind: 'unsupported'; reason: string }
