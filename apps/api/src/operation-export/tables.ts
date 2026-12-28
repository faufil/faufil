import {
	asc,
	assignments,
	db,
	eq,
	poiAssignments,
	poiTypes,
	pointsOfInterest,
	zoneTypes,
	zones,
} from '@faufil/db'
import {
	CSV_BOM,
	type ExportFeature,
	csvRow,
	geoJsonCollection,
	kmlDocument,
	kmlPointPlacemark,
	kmlPolygonPlacemark,
} from '@faufil/domain'

import { type ExportContext, assetHistory } from './read'
import type { ZipPiece } from './zip-stream'

// The zip's files other than the traces: the positions in CSV (in batches),
// and the POI, Zones, Affectations and Dépêches, small enough to read at once.

export async function* positionsCsv(context: ExportContext): AsyncGenerator<ZipPiece> {
	const file = 'positions.csv'
	yield { file, data: CSV_BOM + csvRow(['moyen', 'heure', 'lat', 'lon', 'cap', 'vitesse']) }
	for (const asset of context.assets) {
		for await (const rows of assetHistory(context.operation.id, asset.id)) {
			const data = rows
				.map((row) => csvRow([asset.label, row.time, row.lat, row.lon, row.heading, row.speed]))
				.join('')
			yield { file, data }
		}
	}
}

interface PlacedItem extends ExportFeature {
	placemark: string
}

// The KML and the GeoJSON of the same objects, one after the other.
function* placedFiles(name: string, title: string, items: PlacedItem[]): Generator<ZipPiece> {
	yield {
		file: `${name}.kml`,
		data: kmlDocument(
			title,
			items.map((item) => item.placemark),
		),
	}
	yield { file: `${name}.geojson`, data: geoJsonCollection(items) }
}

// A POI without coordinates (left over from the old line and zone POI kinds) has nothing to place.
export async function* poiFiles(context: ExportContext): AsyncGenerator<ZipPiece> {
	const rows = await db
		.select({
			name: pointsOfInterest.name,
			type: poiTypes.name,
			address: pointsOfInterest.address,
			dangerous: pointsOfInterest.dangerous,
			archivedAt: pointsOfInterest.archivedAt,
			lat: pointsOfInterest.lat,
			lon: pointsOfInterest.lon,
		})
		.from(pointsOfInterest)
		.innerJoin(poiTypes, eq(poiTypes.id, pointsOfInterest.poiTypeId))
		.where(eq(pointsOfInterest.operationId, context.operation.id))
		.orderBy(asc(pointsOfInterest.createdAt), asc(pointsOfInterest.id))
	const items = rows.flatMap(({ lat, lon, ...row }) => {
		if (lat === null || lon === null) return []
		const properties = {
			nom: row.name,
			type: row.type,
			adresse: row.address,
			dangereux: row.dangerous,
			archive: row.archivedAt !== null,
		}
		const placemark = kmlPointPlacemark(row.name, properties, { lat, lon })
		return [{ placemark, geometry: { type: 'Point', coordinates: [lon, lat] }, properties }]
	})
	yield* placedFiles('poi', 'POI', items)
}

export async function* zoneFiles(context: ExportContext): AsyncGenerator<ZipPiece> {
	const rows = await db
		.select({
			name: zones.name,
			kind: zones.type,
			type: zoneTypes.name,
			status: zones.status,
			archivedAt: zones.archivedAt,
			geometry: zones.geometry,
		})
		.from(zones)
		.innerJoin(zoneTypes, eq(zoneTypes.id, zones.zoneTypeId))
		.where(eq(zones.operationId, context.operation.id))
		.orderBy(asc(zones.createdAt), asc(zones.id))
	const items = rows.map((row) => {
		const properties = {
			nom: row.name,
			type: row.type,
			nature: row.kind,
			statut: row.status === 'actif' ? 'active' : 'levée',
			archive: row.archivedAt !== null,
		}
		const placemark = kmlPolygonPlacemark(row.name, properties, row.geometry.coordinates)
		return { placemark, geometry: row.geometry, properties }
	})
	yield* placedFiles('zones', 'Zones', items)
}

function assetLabels(context: ExportContext): Map<string, string> {
	return new Map(context.assets.map((asset) => [asset.id, asset.label]))
}

export async function* assignmentsCsv(context: ExportContext): AsyncGenerator<ZipPiece> {
	const rows = await db
		.select({
			userId: assignments.userId,
			assetId: assignments.assetId,
			startedAt: assignments.startedAt,
			endedAt: assignments.endedAt,
		})
		.from(assignments)
		.where(eq(assignments.operationId, context.operation.id))
		.orderBy(asc(assignments.startedAt), asc(assignments.id))
	const labels = assetLabels(context)
	const lines = rows.map((row) =>
		csvRow([
			context.personLabel(row.userId),
			labels.get(row.assetId) ?? null,
			row.startedAt,
			row.endedAt,
		]),
	)
	const head = CSV_BOM + csvRow(['personne', 'moyen', 'debut', 'fin'])
	yield { file: 'affectations.csv', data: head + lines.join('') }
}

export async function* dispatchesCsv(context: ExportContext): AsyncGenerator<ZipPiece> {
	const rows = await db
		.select({
			assetId: poiAssignments.assetId,
			poi: pointsOfInterest.name,
			targetAssetId: poiAssignments.targetAssetId,
			startedAt: poiAssignments.startedAt,
			acknowledgedAt: poiAssignments.acknowledgedAt,
			arrivedAt: poiAssignments.arrivedAt,
			endedAt: poiAssignments.endedAt,
		})
		.from(poiAssignments)
		.leftJoin(pointsOfInterest, eq(pointsOfInterest.id, poiAssignments.poiId))
		.where(eq(poiAssignments.operationId, context.operation.id))
		.orderBy(asc(poiAssignments.startedAt), asc(poiAssignments.id))
	const labels = assetLabels(context)
	const lines = rows.map((row) => {
		const target = row.targetAssetId ? (labels.get(row.targetAssetId) ?? null) : row.poi
		const destination = row.targetAssetId ? 'moyen' : 'poi'
		return csvRow([
			labels.get(row.assetId) ?? null,
			destination,
			target,
			row.startedAt,
			row.acknowledgedAt,
			row.arrivedAt,
			row.endedAt,
		])
	})
	const head =
		CSV_BOM +
		csvRow([
			'moyen',
			'type_destination',
			'destination',
			'depart',
			'prise_de_connaissance',
			'arrivee',
			'fin',
		])
	yield { file: 'depeches.csv', data: head + lines.join('') }
}
