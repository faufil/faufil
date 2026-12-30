import { readFile } from 'node:fs/promises'
import {
	LAYER_MAX_VERTICES,
	LayerImportError,
	layerFeatureGeometrySchema,
	pickFeatureName,
	readLayerExportFields,
	thinLine,
	toLayerProperties,
} from '@faufil/domain'

import type { ImportedObject } from './insert-objects'

// A GeoJSON file (already in WGS84, as GDAL wrote it) read feature by
// feature: multi-part geometries are split, a line longer than an Objet holds is
// thinned (a recorded track), anything that is not a valid point, line
// or polygon is counted as invalid, and the `faufil_*` keys of an app export (or the
// former `navis_*` ones) are read back.

type Json = Record<string, unknown>

function isRecord(value: unknown): value is Json {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Horizontal coordinates only, whatever the source carried.
function xy(position: unknown): [number, number] | null {
	if (!Array.isArray(position) || position.length < 2) return null
	const [lon, lat] = position
	return typeof lon === 'number' && typeof lat === 'number' ? [lon, lat] : null
}

function xyList(positions: unknown): [number, number][] | null {
	if (!Array.isArray(positions)) return null
	const out: [number, number][] = []
	for (const position of positions) {
		const point = xy(position)
		if (!point) return null
		out.push(point)
	}
	return out
}

function polygonRings(rings: unknown): [number, number][][] | null {
	if (!Array.isArray(rings)) return null
	const out: [number, number][][] = []
	for (const ring of rings) {
		const list = xyList(ring)
		if (!list) return null
		out.push(list)
	}
	return out
}

// Splits a GeoJSON geometry into simple parts; `null` entries stand for a part
// that could not be read (counted as invalid by the caller).
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one flat case per GeoJSON geometry type
export function explodeGeometry(geometry: unknown): (unknown | null)[] {
	if (!isRecord(geometry)) return [null]
	const { type, coordinates } = geometry
	switch (type) {
		case 'Point': {
			const point = xy(coordinates)
			return [point ? { type: 'Point', coordinates: point } : null]
		}
		case 'LineString': {
			const list = xyList(coordinates)
			return [list ? { type: 'LineString', coordinates: thinLine(list, LAYER_MAX_VERTICES) } : null]
		}
		case 'Polygon': {
			const rings = polygonRings(coordinates)
			return [rings ? { type: 'Polygon', coordinates: rings } : null]
		}
		case 'MultiPoint':
			return Array.isArray(coordinates)
				? coordinates.flatMap((part) => explodeGeometry({ type: 'Point', coordinates: part }))
				: [null]
		case 'MultiLineString':
			return Array.isArray(coordinates)
				? coordinates.flatMap((part) => explodeGeometry({ type: 'LineString', coordinates: part }))
				: [null]
		case 'MultiPolygon':
			return Array.isArray(coordinates)
				? coordinates.flatMap((part) => explodeGeometry({ type: 'Polygon', coordinates: part }))
				: [null]
		case 'GeometryCollection':
			return Array.isArray(geometry.geometries)
				? geometry.geometries.flatMap((part) => explodeGeometry(part))
				: [null]
		default:
			return [null]
	}
}

// One GeoJSON feature → its Objets (one per valid part), the parts left out and
// its attribute names.
export function readFeature(feature: unknown) {
	if (!isRecord(feature)) return { objects: [], invalid: 1, keys: [] }
	const {
		properties,
		name: ownName,
		...fields
	} = readLayerExportFields(toLayerProperties(feature.properties))
	const name = ownName?.slice(0, 200) ?? pickFeatureName(properties)
	const objects: ImportedObject[] = []
	let invalid = 0
	for (const part of explodeGeometry(feature.geometry)) {
		const checked = layerFeatureGeometrySchema.safeParse(part)
		if (checked.success) objects.push({ geometry: checked.data, name, properties, ...fields })
		else invalid++
	}
	return { objects, invalid, keys: Object.keys(properties) }
}

export async function readFeatures(path: string): Promise<unknown[]> {
	let parsed: unknown
	try {
		parsed = JSON.parse(await readFile(path, 'utf8'))
	} catch {
		throw new LayerImportError('too-large', 'La source est trop volumineuse pour être lue.')
	}
	return isRecord(parsed) && Array.isArray(parsed.features) ? parsed.features : []
}
