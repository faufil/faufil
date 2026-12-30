import { IMPORT_BATCH_MAX_FEATURES, LayerImportError } from '@faufil/domain'

import { filterToPerimeter } from './analyze'
import type { Perimeter } from './gdal'
import type { ImportedObject } from './insert-objects'
import { perimeterOf } from './read-source'

// The objects a staged reading hands to a commit or to the POI and Zones lot wizard:
// all of them, or those of the Operation's Périmètre when asked.
export async function stagedObjectsWithin(
	objects: ImportedObject[],
	operationId: string,
	perimeterOnly: boolean,
): Promise<{ perimeter: Perimeter | null; objects: ImportedObject[] }> {
	const perimeter = perimeterOnly ? await perimeterOf(operationId) : null
	if (perimeterOnly && !perimeter) {
		throw new LayerImportError('unreadable', 'Cette Opération n’a pas de Périmètre.')
	}
	return { perimeter, objects: filterToPerimeter(objects, perimeter) }
}

export interface StagedFeatureCollection {
	type: 'FeatureCollection'
	features: {
		type: 'Feature'
		geometry: ImportedObject['geometry']
		properties: Record<string, string>
	}[]
}

// A staged reading as WGS84 GeoJSON for a POI and Zones lot: multi-part geometries are
// already split, and `properties.name` carries the name the import found, ahead of the
// source's own attributes. The lot's ceiling applies: above it, nothing is sent.
export async function stagedFeatureCollection(
	staged: { format: string; objects: ImportedObject[] },
	operationId: string,
	perimeterOnly: boolean,
): Promise<StagedFeatureCollection> {
	if (staged.format === 'pmtiles') {
		throw new LayerImportError('unsupported-format', 'Un fichier PMTiles ne s’ajoute qu’en calque.')
	}
	const { objects } = await stagedObjectsWithin(staged.objects, operationId, perimeterOnly)
	if (objects.length > IMPORT_BATCH_MAX_FEATURES) {
		throw new LayerImportError('too-large', 'Trop d’objets pour des POI et des Zones.', {
			validCount: objects.length,
		})
	}
	return {
		type: 'FeatureCollection',
		features: objects.map((object) => ({
			type: 'Feature',
			geometry: object.geometry,
			properties: { ...object.properties, name: object.name },
		})),
	}
}
