import { asc, db, eq, operations, phoneMeasures } from '@faufil/db'
import { CSV_BOM, csvRow } from '@faufil/domain'

import type { ZipPiece } from '../operation-export/zip-stream'

// `mesures-du-telephone.csv` : les Mesures du téléphone de la personne,
// gardées 30 jours. Aucune coordonnée n'y est jamais écrite.

const yesNo = (value: boolean | null) => (value === null ? null : value ? 'oui' : 'non')

export async function* phoneMeasuresCsv(userId: string): AsyncGenerator<ZipPiece> {
	const rows = await db
		.select({ operation: operations.name, measure: phoneMeasures })
		.from(phoneMeasures)
		.innerJoin(operations, eq(operations.id, phoneMeasures.operationId))
		.where(eq(phoneMeasures.userId, userId))
		.orderBy(asc(phoneMeasures.capturedAt), asc(phoneMeasures.id))
	const header = csvRow([
		'operation',
		'source',
		'heure',
		'reception',
		'batterie',
		'en_charge',
		'reseau',
		'signal',
		'economiseur',
		'app',
		'ecran_allume',
		'sortie_en_solo',
		'activite',
		'en_mouvement',
		'altitude',
		'distance',
		'evenement',
		'raison_arret',
		'lancement',
		'systeme',
		'version_app',
	])
	const lines = rows.map(({ operation, measure: m }) =>
		csvRow([
			operation,
			m.source,
			m.capturedAt,
			m.receivedAt,
			m.batteryLevel,
			yesNo(m.isCharging),
			m.network,
			m.signal,
			yesNo(m.powerSaver),
			m.appState,
			yesNo(m.screenOn),
			yesNo(m.soloOutingActive),
			m.activity,
			yesNo(m.isMoving),
			m.altitude,
			m.odometer,
			m.event,
			m.exitReason,
			m.launchId,
			m.osVersion,
			m.appVersion,
		]),
	)
	yield { file: 'mesures-du-telephone.csv', data: CSV_BOM + header + lines.join('') }
}
