import { join } from 'node:path'
import {
	LayerImportError,
	type LayerImportFormat,
	type LayerImportSummary,
	type NumberStepsSummary,
} from '@faufil/domain'

import { analyzeGeoJsonFiles, summarize } from './analyze'
import { type GdalLayerInfo, type Perimeter, convertLayerToGeoJson } from './gdal'
import type { ImportedObject } from './insert-objects'
import { numberStepsOfSource } from './number-steps'
import { checkPmtiles, pmtilesSummary } from './pmtiles-copy'
import { perimeterOf, readSource } from './read-source'
import type { FetchedSource } from './source'

// What the import service reads from a fetched source before a
// commit or a refresh. GDAL reads every format but PMTiles, which is only
// checked and copied as is.

export interface StagedReading {
	summary: LayerImportSummary
	layerNames: string[]
	geoJsonFiles: string[]
	validObjects: ImportedObject[]
	invalidCount: number
	featureTotal: number
}

export async function readForStage(
	fetched: FetchedSource,
	directory: string,
	input: { operationId: string; format: LayerImportFormat | undefined; threshold: number },
): Promise<StagedReading> {
	if (fetched.format === 'pmtiles') {
		const check = await checkPmtiles(fetched.path, fetched.layer)
		return {
			summary: pmtilesSummary(fetched, check),
			layerNames: check.layerNames,
			geoJsonFiles: [],
			validObjects: [],
			invalidCount: 0,
			featureTotal: 0,
		}
	}
	const { kept, total } = await readSource(fetched)
	const geoJsonFiles: string[] = []
	for (const [index, info] of kept.entries()) {
		const file = join(directory, `layer-${index}.geojson`)
		await convertLayerToGeoJson(fetched.format, fetched.path, info.name, file)
		geoJsonFiles.push(file)
	}
	const analysis = await analyzeGeoJsonFiles(geoJsonFiles)
	if (analysis.objects.length === 0) {
		throw new LayerImportError('invalid-geometries', 'Aucune géométrie valide dans la source.', {
			validCount: 0,
			invalidCount: analysis.invalidCount,
		})
	}
	const perimeter = await perimeterOf(input.operationId)
	const first = kept[0] as GdalLayerInfo
	const layerNames = kept.map((info) => info.name)
	const summary = summarize(
		analysis,
		{
			format: input.format ?? fetched.format,
			crs: first.crs as { name: string; epsg: number | null },
			layerNames,
		},
		perimeter,
		input.threshold,
	)
	return {
		summary,
		layerNames,
		geoJsonFiles,
		validObjects: analysis.objects,
		invalidCount: analysis.invalidCount,
		featureTotal: total,
	}
}

// The layers a refresh writes and how many objects GDAL counted (0 for a PMTiles).
export async function readForLink(
	fetched: FetchedSource,
): Promise<{ names: string[]; total: number }> {
	if (fetched.format === 'pmtiles') {
		const check = await checkPmtiles(fetched.path, fetched.layer)
		return { names: check.layerNames, total: 0 }
	}
	const { kept, total } = await readSource(fetched)
	return { names: kept.map((info) => info.name), total }
}

// A copied PMTiles has no steps: its link offers the gradient only.
export function linkNumberSteps(
	fetched: FetchedSource,
	names: string[],
	directory: string,
	perimeter: Perimeter | null,
): Promise<NumberStepsSummary | null> {
	if (fetched.format === 'pmtiles') return Promise.resolve(null)
	return numberStepsOfSource(fetched, names, directory, perimeter)
}
