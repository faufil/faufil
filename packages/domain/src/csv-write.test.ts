import { describe, expect, it } from 'vitest'

import { csvRow, csvText } from './csv-write'

describe('csvText', () => {
	it.each(['=', '+', '-', '@', '\t', '\r'])(
		'prefixes a text starting with %j so a spreadsheet keeps it as text',
		(first) => {
			const value = `${first}SUM(A1)`
			const quoted = /[\r]/.test(value)
			expect(csvText(value)).toBe(quoted ? `"'${value}"` : `'${value}`)
		},
	)

	it('leaves an ordinary text unchanged', () => {
		expect(csvText('RAS, secteur 2 = calme')).toBe('"RAS, secteur 2 = calme"')
		expect(csvText('VSAV 1 parti')).toBe('VSAV 1 parti')
		expect(csvText('')).toBe('')
		expect(csvText(null)).toBe('')
	})
})

describe('csvRow', () => {
	it('quotes per RFC 4180 and ends with CRLF', () => {
		expect(csvRow(['a,b', 'say "hi"', null, 1.5, new Date('2026-01-02T03:04:05Z')])).toBe(
			'"a,b","say ""hi""",,1.5,2026-01-02T03:04:05.000Z\r\n',
		)
	})

	it('neutralises a text value a spreadsheet would run as a formula', () => {
		expect(csvRow(['=HYPERLINK("x")', '+1', '-2', '@SUM'])).toBe(
			`"'=HYPERLINK(""x"")",'+1,'-2,'@SUM\r\n`,
		)
		// Numbers are numbers: a negative value stays as is.
		expect(csvRow([-2.5])).toBe('-2.5\r\n')
	})
})
