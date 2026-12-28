import { describe, expect, it } from 'vitest'

import { decodeCsvBytes, detectCsvDelimiter, isBlankRow, parseCsv } from './csv'

describe('detectCsvDelimiter', () => {
	it.each([
		['Nom;Type;Équipe\nVSAV 1;VSAV;Nord', ';'],
		['Nom,Type,Équipe\nVSAV 1,VSAV,Nord', ','],
		['Nom\tType\tÉquipe\nVSAV 1\tVSAV\tNord', '\t'],
	])('finds the separator of %j', (text, expected) => {
		expect(detectCsvDelimiter(text)).toBe(expected)
	})

	it('ignores separators inside quotes and leading blank lines', () => {
		expect(detectCsvDelimiter('\n\n"a,b,c";d;e\n')).toBe(';')
	})

	it('defaults to a semicolon for a single column', () => {
		expect(detectCsvDelimiter('Nom\nVSAV 1')).toBe(';')
	})
})

describe('parseCsv', () => {
	it('reads each of the three separators', () => {
		const expected = [
			['Nom', 'Type'],
			['VSAV 1', 'VSAV'],
		]
		expect(parseCsv('Nom;Type\nVSAV 1;VSAV\n')).toEqual(expected)
		expect(parseCsv('Nom,Type\r\nVSAV 1,VSAV\r\n')).toEqual(expected)
		expect(parseCsv('Nom\tType\nVSAV 1\tVSAV')).toEqual(expected)
	})

	it('drops a byte order mark', () => {
		expect(parseCsv('\uFEFFNom;Type\nA;B')).toEqual([
			['Nom', 'Type'],
			['A', 'B'],
		])
	})

	it('reads quotes, doubled quotes, separators and line breaks in a cell', () => {
		const text = 'Nom;Note\n"VSAV ""1""";"a;b"\n"Poste\r\navancé";x\n'
		expect(parseCsv(text)).toEqual([
			['Nom', 'Note'],
			['VSAV "1"', 'a;b'],
			['Poste\r\navancé', 'x'],
		])
	})

	it('keeps blank lines as empty rows so row numbers stay right', () => {
		const rows = parseCsv('Nom\n\nVSAV 1\n;\nVL 2\n')
		expect(rows).toEqual([['Nom'], [], ['VSAV 1'], ['', ''], ['VL 2']])
		expect(rows.filter((row) => !isBlankRow(row))).toEqual([['Nom'], ['VSAV 1'], ['VL 2']])
	})

	it('keeps a quote in the middle of a cell as text', () => {
		expect(parseCsv('Nom;Type\nCamion 3"5;VL\nVSAV 1;VSAV\n')).toEqual([
			['Nom', 'Type'],
			['Camion 3"5', 'VL'],
			['VSAV 1', 'VSAV'],
		])
	})

	it('keeps empty trailing cells', () => {
		expect(parseCsv('a;;\n')).toEqual([['a', '', '']])
	})

	it('reads __proto__ and constructor as ordinary text', () => {
		const rows = parseCsv('__proto__;constructor\n')
		expect(rows).toEqual([['__proto__', 'constructor']])
		expect(({} as Record<string, unknown>).polluted).toBeUndefined()
	})
})

describe('decodeCsvBytes', () => {
	it('reads UTF-8 with and without a byte order mark', () => {
		const utf8 = new TextEncoder().encode('Équipe;Nom')
		expect(decodeCsvBytes(utf8)).toBe('Équipe;Nom')
		const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8])
		expect(parseCsv(decodeCsvBytes(withBom))).toEqual([['Équipe', 'Nom']])
	})

	it('falls back to Windows-1252, as Excel writes in French', () => {
		// « Équipe;Côte » : É = 0xC9, ô = 0xF4, invalid alone in UTF-8.
		const bytes = new Uint8Array([0xc9, ...new TextEncoder().encode('quipe;C'), 0xf4, 0x74, 0x65])
		expect(decodeCsvBytes(bytes)).toBe('Équipe;Côte')
	})
})
