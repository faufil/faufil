// Lire le fichier d'« Importer des moyens » dans le navigateur. Rien n'est lu
// sur le serveur : il ne reçoit que les lignes retenues (assetCopy.createMany).
// Un CSV est lu ici même (parseur pur de @faufil/domain) ; un .xlsx dans un Web Worker
// créé pour lui et arrêté après 10 secondes, pour qu'un fichier piégé ne fige pas l'app.

import {
	ASSET_IMPORT_MAX_BYTES,
	ASSET_IMPORT_MAX_ROWS,
	decodeCsvBytes,
	isBlankRow,
	parseCsv,
} from '@faufil/domain'

import { type WorkbookContent, toTextRows } from './read-workbook'
import type { SpreadsheetWorkerRequest, SpreadsheetWorkerResponse } from './spreadsheet-worker'

export const SPREADSHEET_READ_TIMEOUT_MS = 10_000

export type SpreadsheetReadError =
	| 'too-large'
	| 'too-many-rows'
	| 'legacy-xls'
	| 'unsupported'
	| 'unreadable'
	| 'timeout'

export class SpreadsheetReadFailure extends Error {
	constructor(readonly reason: SpreadsheetReadError) {
		super(reason)
		this.name = 'SpreadsheetReadFailure'
	}
}

// Les feuilles du classeur (vide pour un CSV), la feuille lue et ses lignes.
export type SpreadsheetContent = WorkbookContent

export interface WorkerLike {
	onmessage: ((event: MessageEvent<SpreadsheetWorkerResponse>) => void) | null
	onerror: ((event: unknown) => void) | null
	postMessage(message: SpreadsheetWorkerRequest, transfer: Transferable[]): void
	terminate(): void
}

export interface ReadSpreadsheetOptions {
	// Pour un classeur : la feuille à lire, la première sinon.
	sheet?: string
	timeoutMs?: number
	createWorker?: () => WorkerLike
}

// Les gestionnaires d'un vrai Worker sont typés pour ses propres événements ; WorkerLike en demande moins.
const createSpreadsheetWorker = (): WorkerLike =>
	new Worker(new URL('./spreadsheet-worker.ts', import.meta.url), {
		type: 'module',
	}) as unknown as WorkerLike

function formatOf(fileName: string): 'csv' | 'xlsx' | 'xls' | null {
	const extension = fileName.toLowerCase().split('.').pop()
	if (extension === 'csv' || extension === 'txt' || extension === 'tsv') return 'csv'
	if (extension === 'xlsx') return 'xlsx'
	if (extension === 'xls') return 'xls'
	return null
}

export async function readSpreadsheetFile(
	file: File,
	options: ReadSpreadsheetOptions = {},
): Promise<SpreadsheetContent> {
	if (file.size > ASSET_IMPORT_MAX_BYTES) throw new SpreadsheetReadFailure('too-large')
	return readSpreadsheetBytes(file.name, await file.arrayBuffer(), options)
}

export async function readSpreadsheetBytes(
	fileName: string,
	bytes: ArrayBuffer,
	options: ReadSpreadsheetOptions = {},
): Promise<SpreadsheetContent> {
	if (bytes.byteLength > ASSET_IMPORT_MAX_BYTES) throw new SpreadsheetReadFailure('too-large')
	const format = formatOf(fileName)
	if (format === 'xls') throw new SpreadsheetReadFailure('legacy-xls')
	if (format === null) throw new SpreadsheetReadFailure('unsupported')
	const content =
		format === 'csv'
			? { sheetNames: [], sheet: '', rows: parseCsv(decodeCsvBytes(new Uint8Array(bytes))) }
			: await readInWorker(bytes, options)
	// Titres compris : une ligne de plus que la limite des Moyens.
	if (content.rows.filter((row) => !isBlankRow(row)).length > ASSET_IMPORT_MAX_ROWS + 1) {
		throw new SpreadsheetReadFailure('too-many-rows')
	}
	return content
}

function readInWorker(bytes: ArrayBuffer, options: ReadSpreadsheetOptions) {
	const worker = (options.createWorker ?? createSpreadsheetWorker)()
	return new Promise<SpreadsheetContent>((resolve, reject) => {
		const finish = (outcome: () => void) => {
			clearTimeout(timer)
			worker.terminate()
			outcome()
		}
		const timer = setTimeout(
			() => finish(() => reject(new SpreadsheetReadFailure('timeout'))),
			options.timeoutMs ?? SPREADSHEET_READ_TIMEOUT_MS,
		)
		worker.onerror = () => finish(() => reject(new SpreadsheetReadFailure('unreadable')))
		worker.onmessage = (event) => {
			const response = event.data
			if (!response?.ok) {
				finish(() => reject(new SpreadsheetReadFailure('unreadable')))
				return
			}
			// Ce que rend le worker est vérifié une seconde fois : des chaînes seulement.
			const sheetNames = toTextRows([response.sheetNames])[0] ?? []
			const content = { sheetNames, sheet: String(response.sheet), rows: toTextRows(response.rows) }
			finish(() => resolve(content))
		}
		worker.postMessage({ bytes, sheet: options.sheet }, [bytes])
	})
}
