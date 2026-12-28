import type { LayerFeatureGeometry, LayerImportSummary } from '@faufil/domain'

import type { Perimeter } from './gdal'
import { readFeature, readFeatures } from './geojson-features'
import type { ImportedObject } from './insert-objects'

export { explodeGeometry } from './geojson-features'

// GeoJSON (already in WGS84, as GDAL wrote it) → the Objets
// de calque it would give, their summary and the perimeter filter.

export interface Analysis {
	objects: ImportedObject[]
	invalidCount: number
	attributes: string[]
}

const MAX_ATTRIBUTE_NAMES = 50

function addAttributes(attributes: Set<string>, keys: string[]) {
	for (const key of keys) {
		if (attributes.size < MAX_ATTRIBUTE_NAMES) attributes.add(key)
	}
}

export async function analyzeGeoJsonFiles(paths: string[]): Promise<Analysis> {
	const objects: ImportedObject[] = []
	let invalidCount = 0
	const attributes = new Set<string>()

	for (const path of paths) {
		for (const feature of await readFeatures(path)) {
			const read = readFeature(feature)
			invalidCount += read.invalid
			for (const object of read.objects) objects.push(object)
			addAttributes(attributes, read.keys)
		}
	}
	return { objects, invalidCount, attributes: [...attributes] }
}

export function boundsOf(geometry: LayerFeatureGeometry): Perimeter {
	const positions: [number, number][] =
		geometry.type === 'Point'
			? [geometry.coordinates]
			: geometry.type === 'LineString'
				? geometry.coordinates
				: geometry.coordinates.flat()
	let west = Number.POSITIVE_INFINITY
	let south = Number.POSITIVE_INFINITY
	let east = Number.NEGATIVE_INFINITY
	let north = Number.NEGATIVE_INFINITY
	for (const [lon, lat] of positions) {
		west = Math.min(west, lon)
		east = Math.max(east, lon)
		south = Math.min(south, lat)
		north = Math.max(north, lat)
	}
	return { west, south, east, north }
}

export function intersectsPerimeter(geometry: LayerFeatureGeometry, perimeter: Perimeter): boolean {
	const box = boundsOf(geometry)
	return (
		box.east >= perimeter.west &&
		box.west <= perimeter.east &&
		box.north >= perimeter.south &&
		box.south <= perimeter.north
	)
}

export function filterToPerimeter(
	objects: ImportedObject[],
	perimeter: Perimeter | null,
): ImportedObject[] {
	return perimeter
		? objects.filter((object) => intersectsPerimeter(object.geometry, perimeter))
		: objects
}

export function summarize(
	analysis: Analysis,
	base: Pick<LayerImportSummary, 'format' | 'crs' | 'layerNames'>,
	perimeter: Perimeter | null,
	threshold: number,
): LayerImportSummary {
	const byGeometry = { point: 0, line: 0, polygon: 0 }
	let extent: LayerImportSummary['extent'] = null
	for (const { geometry } of analysis.objects) {
		if (geometry.type === 'Point') byGeometry.point++
		else if (geometry.type === 'LineString') byGeometry.line++
		else byGeometry.polygon++
		const box = boundsOf(geometry)
		extent = extent
			? [
					Math.min(extent[0], box.west),
					Math.min(extent[1], box.south),
					Math.max(extent[2], box.east),
					Math.max(extent[3], box.north),
				]
			: [box.west, box.south, box.east, box.north]
	}
	const validCount = analysis.objects.length
	return {
		...base,
		featureCount: validCount + analysis.invalidCount,
		byGeometry,
		validCount,
		invalidCount: analysis.invalidCount,
		attributes: analysis.attributes,
		extent,
		inPerimeterCount: perimeter ? filterToPerimeter(analysis.objects, perimeter).length : null,
		asLinkedLayer: validCount > threshold,
	}
}
