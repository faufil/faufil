import { describe, expect, it } from 'vitest'

import {
	ASSET_IMPORT_MAX_ROWS,
	WHOLE_FILE_TYPE_KEY,
	assetImportInputSchema,
	assetImportTypesToChoose,
	buildAssetImportPreview,
	guessAssetImportColumns,
	isAssetImportLineSelectable,
} from './asset-import'

const VSAV = '0190f0a0-0000-7000-8000-000000000001'
const VL = '0190f0a0-0000-7000-8000-000000000002'
const types = [
	{ id: VSAV, name: 'VSAV' },
	{ id: VL, name: 'Véhicule léger' },
]
const header = ['Nom', 'Type', 'Équipe']

describe('guessAssetImportColumns', () => {
	it('recognizes French and English titles, without accents or case', () => {
		expect(guessAssetImportColumns(['ÉQUIPE', 'nom', 'Type'])).toEqual({
			name: 1,
			type: 2,
			team: 0,
		})
		expect(guessAssetImportColumns(['Team', 'Asset type', 'Name'])).toEqual({
			name: 2,
			type: 1,
			team: 0,
		})
	})

	it('leaves an unknown column empty', () => {
		expect(guessAssetImportColumns(['Indicatif', 'Remarque'])).toEqual({
			name: 0,
			type: null,
			team: null,
		})
	})

	it('treats __proto__ and constructor as ordinary titles', () => {
		expect(guessAssetImportColumns(['__proto__', 'constructor'])).toEqual({
			name: null,
			type: null,
			team: null,
		})
	})
})

describe('assetImportTypesToChoose', () => {
	const columns = guessAssetImportColumns(header)

	it('lists each file value without a Type of the same name, once', () => {
		const rows = [
			header,
			['A', 'vsav', ''],
			['B', 'Drone', ''],
			['C', 'drône', ''],
			['D', 'VL', ''],
		]
		const toChoose = assetImportTypesToChoose({ rows, hasHeader: true, columns, types })
		expect([...toChoose]).toEqual([
			['drone', 'Drone'],
			['vl', 'VL'],
		])
	})

	it('asks one choice for the whole file without a Type column', () => {
		const toChoose = assetImportTypesToChoose({
			rows: [['A']],
			hasHeader: false,
			columns: { name: 0, type: null, team: null },
			types,
		})
		expect([...toChoose]).toEqual([[WHOLE_FILE_TYPE_KEY, '']])
	})

	it('keeps __proto__ as a value to choose', () => {
		const rows = [header, ['A', '__proto__', '']]
		const toChoose = assetImportTypesToChoose({ rows, hasHeader: true, columns, types })
		expect([...toChoose.keys()]).toEqual(['__proto__'])
	})
})

describe('buildAssetImportPreview', () => {
	const columns = guessAssetImportColumns(header)
	const base = { hasHeader: true, columns, types, existingNames: ['VSAV 9'] }

	it('marks errors with their file line and leaves the good lines ready', () => {
		const rows = [
			header,
			['VSAV 1', 'VSAV', 'Nord'],
			[],
			['', 'VSAV', 'Nord'],
			['x'.repeat(101), 'VSAV', ''],
			['Drone 1', 'Drone', ''],
			['VL 1', 'véhicule leger', ' '],
		]
		const lines = buildAssetImportPreview({ ...base, rows, typeChoices: new Map() })
		expect(lines.map((line) => [line.line, line.status])).toEqual([
			[2, 'ready'],
			[4, 'empty-name'],
			[5, 'name-too-long'],
			[6, 'type-to-choose'],
			[7, 'ready'],
		])
		expect(lines[0]).toMatchObject({ name: 'VSAV 1', assetTypeId: VSAV, teamName: 'Nord' })
		expect(lines[4]).toMatchObject({ assetTypeId: VL, teamName: null })
	})

	it('never picks a Type for an unknown value on its own', () => {
		const rows = [header, ['Drone 1', 'Drone', '']]
		const pending = buildAssetImportPreview({ ...base, rows, typeChoices: new Map() })
		expect(pending[0]).toMatchObject({ status: 'type-to-choose', assetTypeId: null })
		expect(isAssetImportLineSelectable(pending[0] as never)).toBe(false)

		const chosen = buildAssetImportPreview({ ...base, rows, typeChoices: new Map([['drone', VL]]) })
		expect(chosen[0]).toMatchObject({ status: 'ready', assetTypeId: VL })
		const skipped = buildAssetImportPreview({
			...base,
			rows,
			typeChoices: new Map([['drone', null]]),
		})
		expect(skipped[0]?.status).toBe('type-skipped')
	})

	it('uses the whole-file choice without a Type column', () => {
		const lines = buildAssetImportPreview({
			...base,
			rows: [['Nom'], ['A']],
			columns: { name: 0, type: null, team: null },
			typeChoices: new Map([[WHOLE_FILE_TYPE_KEY, VSAV]]),
		})
		expect(lines).toEqual([
			{ line: 2, name: 'A', typeValue: '', teamName: null, assetTypeId: VSAV, status: 'ready' },
		])
	})

	it('marks Moyens already present and duplicates after the first', () => {
		const rows = [header, ['vsav 9', 'VSAV', ''], ['VSAV 1', 'VSAV', ''], ['Vsav 1 ', 'VSAV', '']]
		const lines = buildAssetImportPreview({ ...base, rows, typeChoices: new Map() })
		expect(lines.map((line) => line.status)).toEqual(['already-present', 'ready', 'duplicate'])
	})

	it('shows everything as already present once the file is imported', () => {
		const rows = [header, ['VSAV 1', 'VSAV', ''], ['VL 1', 'VSAV', 'Sud']]
		const lines = buildAssetImportPreview({
			...base,
			rows,
			typeChoices: new Map(),
			existingNames: ['VSAV 1', 'VL 1'],
		})
		expect(lines.every((line) => line.status === 'already-present')).toBe(true)
	})
})

describe('assetImportInputSchema', () => {
	const scope = {
		operationId: '0190f0a0-0000-7000-8000-0000000000aa',
		organizationId: '0190f0a0-0000-7000-8000-0000000000bb',
	}

	it('trims names and refuses an empty one', () => {
		const parsed = assetImportInputSchema.parse({
			...scope,
			rows: [{ name: ' VSAV 1 ', assetTypeId: VSAV, teamName: null }],
		})
		expect(parsed.rows[0]?.name).toBe('VSAV 1')
		expect(
			assetImportInputSchema.safeParse({
				...scope,
				rows: [{ name: '  ', assetTypeId: VSAV, teamName: null }],
			}).success,
		).toBe(false)
	})

	it(`accepts ${ASSET_IMPORT_MAX_ROWS} rows at most`, () => {
		const row = { name: 'A', assetTypeId: VSAV, teamName: null }
		const rows = (n: number) => Array.from({ length: n }, () => row)
		expect(assetImportInputSchema.safeParse({ ...scope, rows: rows(500) }).success).toBe(true)
		expect(assetImportInputSchema.safeParse({ ...scope, rows: rows(501) }).success).toBe(false)
	})
})
