import { describe, expect, it } from 'vitest'

import { buildJournalCsv, buildJournalXlsx } from './journal-export'

// Journal text is written by members; a cell starting with `=` must stay text
// when someone else opens the file in a spreadsheet.
describe('buildJournalCsv', () => {
	it('keeps a text that a spreadsheet would run as a formula as text', () => {
		const csv = buildJournalCsv([['=HYPERLINK("x")', '+1', '-2', '@SUM', '\tA', '\rB']])
		expect(csv).toBe(`\uFEFF"'=HYPERLINK(""x"")",'+1,'-2,'@SUM,'\tA,"'\rB"`)
	})
})

describe('buildJournalXlsx', () => {
	it('stores a text starting with a formula character as a text cell, never a formula', async () => {
		const values = ['=1+1', '+1', '-2', '@SUM(A1)', '\tA', '\rB', 'RAS']
		const buffer = await buildJournalXlsx([values], [['k', 'v']], {
			journal: 'Main courante',
			meta: 'Export',
		})
		const XLSX = await import('xlsx')
		const sheet = XLSX.read(buffer, { type: 'array', cellFormula: true }).Sheets['Main courante']
		if (!sheet) throw new Error('Main courante sheet missing')
		values.forEach((value, column) => {
			const cell = sheet[XLSX.utils.encode_cell({ r: 0, c: column })]
			expect(cell).toMatchObject({ t: 's', v: value })
			expect(cell?.f).toBeUndefined()
		})
	})
})
