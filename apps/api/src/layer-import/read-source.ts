import { db, eq, operations } from '@faufil/db'
import { LayerImportError, type LayerImportFormat } from '@faufil/domain'

import { onlyLayer } from './fetch-packaged'
import { type GdalLayerInfo, type Perimeter, inspectSource } from './gdal'
import type { FetchedSource } from './source'

// Past this many objects the source is too big to read, even as a Calque lié.
const MAX_SOURCE_FEATURES = 300_000
// OpenStreetMap's driver exposes five layers; the others carry relations that are not geometries we keep.
const OSM_KEPT_LAYERS = new Set(['points', 'lines', 'multipolygons'])
// GPX's driver also exposes `route_points` and `track_points`, which repeat every point of a trace.
const GPX_KEPT_LAYERS = new Set(['waypoints', 'routes', 'tracks'])

// The Operation's Périmètre, a WGS84 box, or null when it has none.
export async function perimeterOf(operationId: string): Promise<Perimeter | null> {
	const [operation] = await db
		.select({
			west: operations.perimeterWest,
			south: operations.perimeterSouth,
			east: operations.perimeterEast,
			north: operations.perimeterNorth,
		})
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation) return null
	const { west, south, east, north } = operation
	return west === null || south === null || east === null || north === null
		? null
		: { west, south, east, north }
}

function keptLayers(format: LayerImportFormat, infos: GdalLayerInfo[]): GdalLayerInfo[] {
	return infos.filter(
		(info) =>
			info.hasGeometry &&
			// -1 = the driver cannot count without reading (OpenStreetMap): keep it.
			info.featureCount !== 0 &&
			(format !== 'overpass' || OSM_KEPT_LAYERS.has(info.name)) &&
			(format !== 'gpx' || GPX_KEPT_LAYERS.has(info.name)),
	)
}

// The layers of a fetched source worth converting, refusing what cannot be read:
// nothing to import, too many objects, a layer GDAL cannot place on the globe.
export async function readSource(fetched: FetchedSource) {
	const infos = await inspectSource(fetched.format, fetched.path)
	const kept = keptLayers(fetched.format, onlyLayer(infos, fetched.layer))
	const total = kept.reduce((sum, info) => sum + Math.max(0, info.featureCount), 0)
	if (kept.length === 0) {
		throw new LayerImportError('invalid-geometries', 'La source ne contient aucun objet.', {
			validCount: 0,
			invalidCount: 0,
		})
	}
	if (total > MAX_SOURCE_FEATURES) {
		throw new LayerImportError(
			'too-large',
			`La source contient plus de ${MAX_SOURCE_FEATURES} objets.`,
		)
	}
	const unplaced = kept.find((info) => info.crs === null)
	if (unplaced) {
		throw new LayerImportError(
			'unknown-projection',
			`Le système de coordonnées de la couche « ${unplaced.name} » est inconnu.`,
		)
	}
	return { kept, total }
}
