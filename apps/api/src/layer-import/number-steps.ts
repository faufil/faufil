import { join } from 'node:path'
import { type NumberStepsSummary, summarizeNumberSteps } from '@faufil/domain'

import { analyzeGeoJsonFiles, filterToPerimeter } from './analyze'
import { type Perimeter, convertLayerToGeoJson } from './gdal'
import type { FetchedSource } from './source'

// The steps of a Calque lié's number attributes, kept with
// its link. A refresh reads the new source the way an import stages it, so a
// file of more than 2 000 objects gets the same steps as Objets de calque of the
// same values; only the objects the PMTiles keeps (Périmètre) count. The new
// PMTiles is already written by then: if this reading fails, the refresh still
// succeeds and the link offers the gradient only (null), like an older link.
export async function numberStepsOfSource(
	fetched: FetchedSource,
	layerNames: string[],
	directory: string,
	perimeter: Perimeter | null,
): Promise<NumberStepsSummary | null> {
	try {
		const files: string[] = []
		for (const [index, name] of layerNames.entries()) {
			const file = join(directory, `steps-${index}.geojson`)
			await convertLayerToGeoJson(fetched.format, fetched.path, name, file)
			files.push(file)
		}
		const { objects } = await analyzeGeoJsonFiles(files)
		return summarizeNumberSteps(filterToPerimeter(objects, perimeter))
	} catch {
		return null
	}
}
