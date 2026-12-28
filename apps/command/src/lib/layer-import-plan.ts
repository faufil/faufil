import { LAYER_IMPORT_FEATURE_THRESHOLD, type LayerImportSummary } from '@faufil/domain'

// What the import wizard offers for a summarised source.
// Up to 2 000 objects a source can become Objets de calque; above that, a
// Calque lié in read-only, unless « Ne garder que les objets du Périmètre » brings it back
// under the threshold. The POI/Zones lot (§5) only reads GeoJSON and KML files,
// in the browser, up to the same 2 000.

export interface ImportPlan {
	// The source becomes a Calque lié (read-only, converted by the server).
	linked: boolean
	// How many objects end up on the map with the current choice.
	objectCount: number
	// « Ne garder que les objets du Périmètre » can be offered, with this count.
	perimeterOffer: number | null
	// The « Des POI et des Zones » destination can be picked.
	poiAndZonesAvailable: boolean
}

export function planImport(
	summary: LayerImportSummary,
	options: { perimeterOnly: boolean; isFile: boolean; fileName: string },
): ImportPlan {
	const inPerimeter = summary.inPerimeterCount
	const trimmed = options.perimeterOnly && inPerimeter !== null
	const objectCount = trimmed ? inPerimeter : summary.validCount
	const linked = summary.format === 'pmtiles' || objectCount > LAYER_IMPORT_FEATURE_THRESHOLD
	const perimeterOffer =
		summary.asLinkedLayer && inPerimeter !== null && inPerimeter <= LAYER_IMPORT_FEATURE_THRESHOLD
			? inPerimeter
			: null
	const lower = options.fileName.toLowerCase()
	const readableInBrowser =
		options.isFile &&
		(lower.endsWith('.geojson') || lower.endsWith('.json') || lower.endsWith('.kml'))
	return {
		linked,
		objectCount,
		perimeterOffer,
		poiAndZonesAvailable: readableInBrowser && !linked && !summary.asLinkedLayer,
	}
}

export type DroppedFileKind = 'vector' | 'image' | 'unsupported'

const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg']
const VECTOR_EXTENSIONS = ['.geojson', '.json', '.kml', '.gpkg', '.zip']

export function droppedFileKind(fileName: string): DroppedFileKind {
	const lower = fileName.toLowerCase()
	if (IMAGE_EXTENSIONS.some((extension) => lower.endsWith(extension))) return 'image'
	if (VECTOR_EXTENSIONS.some((extension) => lower.endsWith(extension))) return 'vector'
	return 'unsupported'
}

export function baseName(fileName: string): string {
	return fileName.replace(/\.[^.]+$/, '')
}
