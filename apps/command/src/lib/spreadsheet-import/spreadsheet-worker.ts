// Web Worker créé pour un fichier .xlsx et arrêté ensuite
// (read-spreadsheet-file.ts). Il ne rend que des chaînes de texte.

import * as XLSX from 'xlsx'

import { type WorkbookContent, readWorkbook } from './read-workbook'

export interface SpreadsheetWorkerRequest {
	bytes: ArrayBuffer
	sheet?: string
}

export type SpreadsheetWorkerResponse = ({ ok: true } & WorkbookContent) | { ok: false }

const scope = self as unknown as {
	onmessage: ((event: MessageEvent<SpreadsheetWorkerRequest>) => void) | null
	postMessage: (message: SpreadsheetWorkerResponse) => void
}

// `xlsx` est importé directement : il n'est chargé que dans le bundle de ce worker.
scope.onmessage = (event) => {
	try {
		scope.postMessage({ ok: true, ...readWorkbook(XLSX, event.data.bytes, event.data.sheet) })
	} catch {
		scope.postMessage({ ok: false })
	}
}
