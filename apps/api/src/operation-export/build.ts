import {
	GEOJSON_FOOTER,
	GEOJSON_HEADER,
	GPX_FOOTER,
	type OperationExportData,
	geoJsonLineCoordinates,
	geoJsonLineEnd,
	geoJsonLineStart,
	gpxHeader,
	gpxPoints,
	uniqueFileNamer,
} from '@faufil/domain'

import { type ExportAsset, type ExportContext, type HistoryRow, assetHistory } from './read'
import { assignmentsCsv, dispatchesCsv, poiFiles, positionsCsv, zoneFiles } from './tables'
import type { ZipPiece } from './zip-stream'

// Who exported, and when: written in LISEZMOI.txt. `author` is null without the names option.
export interface ExportHeader {
	exportedAt: Date
	author: string | null
}

// The files of the Operation's zip, in order, as pieces for `zipStream`.
// Times are UTC ISO 8601 (`toISOString`).

export async function* exportPieces(
	context: ExportContext,
	data: OperationExportData[],
	header: ExportHeader,
): AsyncGenerator<ZipPiece> {
	yield { file: 'LISEZMOI.txt', data: readme(context, data, header) }
	if (data.includes('traces')) {
		yield* gpxFiles(context)
		yield* tracesGeoJson(context)
	}
	if (data.includes('positions')) yield* positionsCsv(context)
	if (data.includes('poi')) yield* poiFiles(context)
	if (data.includes('zones')) yield* zoneFiles(context)
	if (data.includes('affectations')) yield* assignmentsCsv(context)
	if (data.includes('depeches')) yield* dispatchesCsv(context)
}

function readme(context: ExportContext, data: OperationExportData[], header: ExportHeader): string {
	const people = context.operation.anonymized
		? 'Opération anonymisée : chaque personne apparaît comme « Anonymisé ».'
		: context.withNames
			? 'Noms des personnes : inclus.'
			: 'Noms des personnes : remplacés par « Personne 1 », « Personne 2 »… et « Moyen temporaire 1 »…'
	return [
		`Export de l'opération « ${context.operation.name} »`,
		`Organisations : ${context.organizations.join(', ')}`,
		`Date de l'export : ${header.exportedAt.toISOString()}`,
		`Auteur de l'export : ${header.author ?? 'non indiqué (export sans noms)'}`,
		`Données : ${data.join(', ')}`,
		people,
		'Un nom tapé à la main dans un POI ou dans le nom d’un moyen reste tel quel.',
		'Heures : UTC, ISO 8601. Coordonnées : WGS 84, degrés décimaux. Cap : degrés. Vitesse : m/s.',
		'',
	].join('\r\n')
}

async function* gpxFiles(context: ExportContext): AsyncGenerator<ZipPiece> {
	// Named at the first position: a Moyen without a file takes no name.
	const nameOf = uniqueFileNamer()
	for (const asset of context.assets) {
		let file = ''
		for await (const rows of assetHistory(context.operation.id, asset.id)) {
			const head = file ? '' : gpxHeader(asset.label)
			file ||= `traces/${nameOf(asset.label)}.gpx`
			yield { file, data: head + gpxPoints(rows) }
		}
		if (file) yield { file, data: GPX_FOOTER }
	}
}

function traceProperties(asset: ExportAsset, start: string, end: string) {
	return {
		nom: asset.label,
		type: asset.type,
		equipe: asset.team,
		organisation: asset.organization,
		debut: start,
		fin: end,
	}
}

async function* tracesGeoJson(context: ExportContext): AsyncGenerator<ZipPiece> {
	const file = 'traces.geojson'
	yield { file, data: GEOJSON_HEADER }
	let written = 0
	for (const asset of context.assets) {
		let first: string | null = null
		let last: HistoryRow | null = null
		let count = 0
		for await (const rows of assetHistory(context.operation.id, asset.id)) {
			const head = first ? '' : geoJsonLineStart(written)
			yield { file, data: head + geoJsonLineCoordinates(rows, first === null) }
			first ??= rows[0]?.time ?? null
			last = rows.at(-1) ?? last
			count += rows.length
		}
		if (!first || !last) continue
		// A LineString needs two positions: a lone one is repeated.
		const lone = count === 1 ? geoJsonLineCoordinates([last], false) : ''
		yield { file, data: lone + geoJsonLineEnd(traceProperties(asset, first, last.time)) }
		written++
	}
	yield { file, data: GEOJSON_FOOTER }
}
