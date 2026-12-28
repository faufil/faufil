import { kml } from '@tmcw/togeojson'

import type { GeoJsonFeatureCollection } from '@faufil/domain'

// The wizard's step 1/2: turn a dropped File into a plain
// GeoJSON FeatureCollection, the only shape `splitFeaturesByGeometry`
// (packages/domain) and everything downstream ever sees. KML is converted
// client-side (`@tmcw/togeojson` + the browser's own `DOMParser`) — the server
// never receives KML, only the already-resolved POI/Zone candidates
// `importBatch.create` inserts.
export type ImportSourceFormat = 'geojson' | 'kml'

export class ImportFileParseError extends Error {}

export function detectImportFormat(filename: string): ImportSourceFormat | null {
	const lower = filename.toLowerCase()
	if (lower.endsWith('.kml')) return 'kml'
	if (lower.endsWith('.geojson') || lower.endsWith('.json')) return 'geojson'
	return null
}

// Design 3f — "fichier illisible" always carries a reason a coordinator can
// act on, never a bare "erreur". Thrown, not returned, so the wizard's step 1
// can short-circuit straight to the error screen the same way a network
// failure would.
export async function parseImportFile(file: File): Promise<{
	format: ImportSourceFormat
	featureCollection: GeoJsonFeatureCollection
}> {
	const format = detectImportFormat(file.name)
	if (!format) {
		throw new ImportFileParseError(
			`Format non reconnu : « ${file.name} ». Seuls les fichiers .geojson, .json et .kml sont acceptés.`,
		)
	}

	const text = await file.text()

	if (format === 'geojson') {
		let parsed: unknown
		try {
			parsed = JSON.parse(text)
		} catch {
			throw new ImportFileParseError(
				`« ${file.name} » n'est pas un JSON valide — vérifiez que le fichier n'est pas tronqué.`,
			)
		}
		if (
			typeof parsed !== 'object' ||
			parsed === null ||
			(parsed as { type?: unknown }).type !== 'FeatureCollection'
		) {
			throw new ImportFileParseError(
				`« ${file.name} » n'est pas une FeatureCollection GeoJSON (le champ "type" attendu est absent ou différent).`,
			)
		}
		return { format, featureCollection: parsed as GeoJsonFeatureCollection }
	}

	let doc: Document
	try {
		doc = new DOMParser().parseFromString(text, 'text/xml')
		const parserError = doc.querySelector('parsererror')
		if (parserError) throw new Error(parserError.textContent ?? 'XML invalide')
	} catch (error) {
		throw new ImportFileParseError(
			`« ${file.name} » n'est pas un XML/KML valide : ${(error as Error).message}`,
		)
	}

	const featureCollection = kml(doc) as GeoJsonFeatureCollection
	return { format, featureCollection }
}
