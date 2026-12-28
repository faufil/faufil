import {
	alerts,
	and,
	asc,
	assets,
	assignments,
	db,
	eq,
	logEntries,
	messageAttachments,
	messages,
	operations,
	organizations,
	positions,
	soloOutings,
	sql,
	teams,
} from '@faufil/db'
import { CSV_BOM, csvRow } from '@faufil/domain'

import type { ZipPiece } from '../operation-export/zip-stream'

// The CSV files of « Mes données »: rows that carry the person's identifier, and
// nothing that names another person. A Moyen temporaire carries its occupant's name, so
// it is written « Moyen temporaire ».

export const TEMPORARY_ASSET = 'Moyen temporaire'
export const assetLabel = sql<string>`case when ${assets.temporary} then ${TEMPORARY_ASSET} else ${assets.name} end`

// UTC ISO 8601, microseconds kept, read as text: no `Date` per row on a million positions.
const positionTime = sql<string>`to_char(${positions.capturedAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`

export async function* assignmentsCsv(userId: string): AsyncGenerator<ZipPiece> {
	const rows = await db
		.select({
			operation: operations.name,
			asset: assetLabel,
			startedAt: assignments.startedAt,
			endedAt: assignments.endedAt,
		})
		.from(assignments)
		.innerJoin(operations, eq(operations.id, assignments.operationId))
		.innerJoin(assets, eq(assets.id, assignments.assetId))
		.where(eq(assignments.userId, userId))
		.orderBy(asc(assignments.startedAt), asc(assignments.id))
	const file = 'affectations.csv'
	yield {
		file,
		data:
			CSV_BOM +
			csvRow(['operation', 'moyen', 'debut', 'fin']) +
			rows.map((row) => csvRow([row.operation, row.asset, row.startedAt, row.endedAt])).join(''),
	}
}

const POSITION_BATCH = 5000

// The person's readings in time order, a batch at a time. `(user_id, captured_at)` is
// unique, so `captured_at` alone is the cursor, and that index serves every batch.
export async function* positionsCsv(
	userId: string,
	batchSize = POSITION_BATCH,
): AsyncGenerator<ZipPiece> {
	const file = 'positions.csv'
	yield {
		file,
		data:
			CSV_BOM +
			csvRow([
				'operation',
				'moyen',
				'heure',
				'lat',
				'lon',
				'precision',
				'cap',
				'vitesse',
				'batterie',
			]),
	}
	let after: string | null = null
	for (;;) {
		const rows = await db
			.select({
				time: positionTime,
				operation: operations.name,
				asset: assetLabel,
				lat: positions.lat,
				lon: positions.lon,
				accuracy: positions.accuracy,
				heading: positions.heading,
				speed: positions.speed,
				battery: positions.batteryLevel,
			})
			.from(positions)
			.innerJoin(operations, eq(operations.id, positions.operationId))
			.innerJoin(assets, eq(assets.id, positions.assetId))
			.where(
				and(
					eq(positions.userId, userId),
					after ? sql`${positions.capturedAt} > ${after}::timestamptz` : undefined,
				),
			)
			.orderBy(asc(positions.capturedAt))
			.limit(batchSize)
		if (rows.length > 0) {
			const data = rows
				.map((row) =>
					csvRow([
						row.operation,
						row.asset,
						row.time,
						row.lat,
						row.lon,
						row.accuracy,
						row.heading,
						row.speed,
						row.battery,
					]),
				)
				.join('')
			yield { file, data }
		}
		const last = rows.at(-1)
		if (!last || rows.length < batchSize) return
		after = last.time
	}
}

// A `manual` entry is text the person wrote: given as is. A `system` entry records one
// of her actions, but its description can name the other person it acted on: only its
// code is given.
export async function* logEntriesCsv(userId: string): AsyncGenerator<ZipPiece> {
	const rows = await db
		.select({
			operation: operations.name,
			createdAt: logEntries.createdAt,
			kind: logEntries.kind,
			code: logEntries.code,
			content: logEntries.content,
			visibility: logEntries.visibility,
		})
		.from(logEntries)
		.innerJoin(operations, eq(operations.id, logEntries.operationId))
		.where(eq(logEntries.authorId, userId))
		.orderBy(asc(logEntries.createdAt), asc(logEntries.id))
	yield {
		file: 'journal.csv',
		data:
			CSV_BOM +
			csvRow(['operation', 'heure', 'nature', 'code', 'texte', 'visibilite']) +
			rows
				.map((row) =>
					row.kind === 'manual'
						? csvRow([row.operation, row.createdAt, 'écrite', null, row.content, row.visibility])
						: csvRow([row.operation, row.createdAt, 'automatique', row.code, null, row.visibility]),
				)
				.join(''),
	}
}

// Her SOS and doubt Alerts, then her Sorties en solo. Who acknowledged or closed them is
// someone else: left out.
export async function* alertsAndOutingsCsv(userId: string): AsyncGenerator<ZipPiece> {
	const [alertRows, outingRows] = await Promise.all([
		db
			.select({
				operation: operations.name,
				asset: assetLabel,
				cause: alerts.cause,
				state: alerts.state,
				openedAt: alerts.openedAt,
				acknowledgedAt: alerts.acknowledgedAt,
				closedAt: alerts.closedAt,
				closeReason: alerts.closeReason,
				lat: alerts.lastLat,
				lon: alerts.lastLon,
			})
			.from(alerts)
			.innerJoin(operations, eq(operations.id, alerts.operationId))
			.innerJoin(assets, eq(assets.id, alerts.assetId))
			.where(eq(alerts.userId, userId))
			.orderBy(asc(alerts.openedAt), asc(alerts.id)),
		db
			.select({
				operation: operations.name,
				asset: assetLabel,
				startedAt: soloOutings.startedAt,
				plannedEndAt: soloOutings.plannedEndAt,
				lastCheckInAt: soloOutings.lastCheckInAt,
				endedAt: soloOutings.endedAt,
			})
			.from(soloOutings)
			.innerJoin(operations, eq(operations.id, soloOutings.operationId))
			.innerJoin(assets, eq(assets.id, soloOutings.assetId))
			.where(eq(soloOutings.userId, userId))
			.orderBy(asc(soloOutings.startedAt), asc(soloOutings.id)),
	])
	const header = csvRow([
		'nature',
		'operation',
		'moyen',
		'debut',
		'fin',
		'cause',
		'etat',
		'prise_en_charge',
		'motif_fin',
		'fin_prevue',
		'dernier_check_in',
		'lat',
		'lon',
	])
	const alertLines = alertRows.map((row) =>
		csvRow([
			'alerte',
			row.operation,
			row.asset,
			row.openedAt,
			row.closedAt,
			row.cause,
			row.state,
			row.acknowledgedAt,
			row.closeReason,
			null,
			null,
			row.lat,
			row.lon,
		]),
	)
	const outingLines = outingRows.map((row) =>
		csvRow([
			'sortie en solo',
			row.operation,
			row.asset,
			row.startedAt,
			row.endedAt,
			null,
			null,
			null,
			null,
			row.plannedEndAt,
			row.lastCheckInAt,
			null,
			null,
		]),
	)
	yield {
		file: 'alertes-et-sorties.csv',
		data: CSV_BOM + header + [...alertLines, ...outingLines].join(''),
	}
}
