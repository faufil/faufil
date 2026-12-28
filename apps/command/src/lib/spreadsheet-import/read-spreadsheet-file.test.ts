import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
	type SpreadsheetContent,
	SpreadsheetReadFailure,
	type WorkerLike,
	readSpreadsheetBytes,
} from './read-spreadsheet-file'
import { readWorkbook } from './read-workbook'

const fixture = async () => {
	const file = await readFile(path.join(__dirname, 'fixtures', 'moyens.xlsx'))
	return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
}

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer

// Runs readWorkbook in-process, as the Web Worker would, or never answers.
function fakeWorker(behavior: 'answer' | 'hang' | 'fail' = 'answer') {
	const worker: WorkerLike & { terminated: boolean } = {
		onmessage: null,
		onerror: null,
		terminated: false,
		terminate() {
			worker.terminated = true
		},
		postMessage(message) {
			if (behavior === 'hang') return
			if (behavior === 'fail') {
				queueMicrotask(() => worker.onerror?.(new Event('error')))
				return
			}
			void import('xlsx').then((XLSX) => {
				const data = { ok: true as const, ...readWorkbook(XLSX, message.bytes, message.sheet) }
				worker.onmessage?.({ data } as MessageEvent)
			})
		},
	}
	return worker
}

const failureOf = async (promise: Promise<SpreadsheetContent>) => {
	const error = await promise.catch((caught: unknown) => caught)
	expect(error).toBeInstanceOf(SpreadsheetReadFailure)
	return (error as SpreadsheetReadFailure).reason
}

afterEach(() => {
	vi.useRealTimers()
})

describe('readSpreadsheetBytes, .xlsx', () => {
	it('reads the first sheet, accents included, and the value of a formula', async () => {
		const worker = fakeWorker()
		const content = await readSpreadsheetBytes('Moyens.XLSX', await fixture(), {
			createWorker: () => worker,
		})
		expect(content.sheetNames).toEqual(['Moyens', 'Réserve'])
		expect(content.sheet).toBe('Moyens')
		expect(content.rows).toEqual([
			['Nom', 'Type', 'Équipe'],
			['VSAV Château-d’Œx', 'VSAV', 'Équipe Nord'],
			['VL 2', 'Véhicule léger', ''],
			['', '', ''],
			['Total', '2', ''],
		])
		expect(worker.terminated).toBe(true)
	})

	it('reads the sheet asked for', async () => {
		const content = await readSpreadsheetBytes('moyens.xlsx', await fixture(), {
			sheet: 'Réserve',
			createWorker: () => fakeWorker(),
		})
		expect(content.rows).toEqual([['Nom'], ['Drône 1']])
	})

	it('counts rows from A1 when the sheet starts lower down', async () => {
		const XLSX = await import('xlsx')
		const sheet = XLSX.utils.sheet_add_aoa({}, [['Nom'], ['VSAV 1']], { origin: 'B3' })
		const book = XLSX.utils.book_new()
		XLSX.utils.book_append_sheet(book, sheet, 'Moyens')
		const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
		const content = await readSpreadsheetBytes('m.xlsx', bytes, {
			createWorker: () => fakeWorker(),
		})
		expect(content.rows).toEqual([
			['', ''],
			['', ''],
			['', 'Nom'],
			['', 'VSAV 1'],
		])
	})

	it('refuses 501 Moyens even with blank rows in between, rather than cutting them', async () => {
		const XLSX = await import('xlsx')
		const rows = [
			['Nom'],
			...Array.from({ length: 501 }, (_, i) => (i % 50 === 0 ? [] : [`M ${i}`])),
		]
		rows.push(...Array.from({ length: 11 }, (_, i) => [`N ${i}`]))
		const book = XLSX.utils.book_new()
		XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Moyens')
		const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
		const reading = readSpreadsheetBytes('m.xlsx', bytes, { createWorker: () => fakeWorker() })
		expect(await failureOf(reading)).toBe('too-many-rows')
	})

	it('stops a reading that never ends after the timeout', async () => {
		vi.useFakeTimers()
		const worker = fakeWorker('hang')
		const reading = readSpreadsheetBytes('moyens.xlsx', await fixture(), {
			createWorker: () => worker,
		})
		vi.advanceTimersByTime(9_999)
		expect(worker.terminated).toBe(false)
		vi.advanceTimersByTime(1)
		expect(await failureOf(reading)).toBe('timeout')
		expect(worker.terminated).toBe(true)
	})

	it('reports a file the worker cannot read', async () => {
		const worker = fakeWorker('fail')
		const reading = readSpreadsheetBytes('moyens.xlsx', await fixture(), {
			createWorker: () => worker,
		})
		expect(await failureOf(reading)).toBe('unreadable')
		expect(worker.terminated).toBe(true)
	})

	it('keeps only text from what the worker sends back', async () => {
		const worker = fakeWorker()
		worker.postMessage = () => {
			const data = { ok: true, sheetNames: [1], sheet: 'S', rows: [[{ a: 1 }, null, 3], 'x'] }
			queueMicrotask(() => worker.onmessage?.({ data } as unknown as MessageEvent))
		}
		const content = await readSpreadsheetBytes('a.xlsx', bytesOf('x'), {
			createWorker: () => worker,
		})
		expect(content).toEqual({
			sheetNames: ['1'],
			sheet: 'S',
			rows: [['[object Object]', '', '3'], []],
		})
	})
})

describe('readSpreadsheetBytes, refusals and .csv', () => {
	it('reads a CSV without a worker', async () => {
		const createWorker = vi.fn()
		const content = await readSpreadsheetBytes('moyens.csv', bytesOf('Nom;Équipe\nVSAV 1;Nord\n'), {
			createWorker,
		})
		expect(content).toEqual({
			sheetNames: [],
			sheet: '',
			rows: [
				['Nom', 'Équipe'],
				['VSAV 1', 'Nord'],
			],
		})
		expect(createWorker).not.toHaveBeenCalled()
	})

	it('refuses the old .xls format and other files', async () => {
		expect(await failureOf(readSpreadsheetBytes('moyens.xls', bytesOf('x')))).toBe('legacy-xls')
		expect(await failureOf(readSpreadsheetBytes('moyens.ods', bytesOf('x')))).toBe('unsupported')
	})

	it('refuses more than 2 MB and more than 500 rows besides the titles', async () => {
		const big = new ArrayBuffer(2 * 1024 * 1024 + 1)
		expect(await failureOf(readSpreadsheetBytes('a.csv', big))).toBe('too-large')
		const lines = (n: number) =>
			['Nom', ...Array.from({ length: n }, (_, i) => `M ${i}`)].join('\n')
		expect((await readSpreadsheetBytes('a.csv', bytesOf(lines(500)))).rows).toHaveLength(501)
		expect(await failureOf(readSpreadsheetBytes('a.csv', bytesOf(lines(501))))).toBe(
			'too-many-rows',
		)
	})
})
