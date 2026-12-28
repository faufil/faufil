import { describe, expect, it } from 'vitest'

import type { BetweenAsset, TravelMatrix } from './between-assets-model'
import { betweenTable, tableCopyText, tintStep } from './between-table-model'

const assets: BetweenAsset[] = [
	{ id: 'a', name: 'Binôme Laval', lat: 44.7, lon: 5.4, stale: false },
	{ id: 'b', name: '4x4\tLaval', lat: 44.705, lon: 5.4, stale: false },
	{ id: 'd', name: 'Drone de veille', lat: 44.75, lon: 5.37, stale: false },
]

const trip = (minutes: number) => ({ durationSeconds: minutes * 60, distanceMeters: minutes * 500 })

const matrix: TravelMatrix = {
	assetIds: ['a', 'b', 'd'],
	rows: [
		{ status: 'ok', slopeIgnored: true, avoidIgnored: false, trips: [trip(0), trip(8), null] },
		{ status: 'ok', slopeIgnored: false, avoidIgnored: false, trips: [trip(9), trip(0), trip(40)] },
		{ status: 'no_profile' },
	],
}

describe('tintStep', () => {
	it('is greenest for the smallest value and bare for the largest', () => {
		expect(tintStep(8, 8, 40)).toBe(3)
		expect(tintStep(24, 8, 40)).toBe(2)
		expect(tintStep(40, 8, 40)).toBe(0)
	})

	it('leaves a case without value bare', () => {
		expect(tintStep(null, 8, 40)).toBe(0)
	})

	it('tints a lone value fully', () => {
		expect(tintStep(5, 5, 5)).toBe(3)
	})
})

describe('betweenTable', () => {
	it('has one row and one column per Moyen, empty on the diagonal', () => {
		const rows = betweenTable('travel', assets, matrix)
		expect(rows.map(({ from }) => from.id)).toEqual(['a', 'b', 'd'])
		expect(rows.every(({ cells }) => cells.length === 3)).toBe(true)
		expect(rows[1]?.cells[1]?.link).toBeNull()
	})

	it('reads each case from its own row: A toward B may differ from B toward A', () => {
		const rows = betweenTable('travel', assets, matrix)
		expect(rows[0]?.cells[1]?.link?.value).toBe(480)
		expect(rows[1]?.cells[0]?.link?.value).toBe(540)
	})

	it('tints by value across the table', () => {
		const rows = betweenTable('travel', assets, matrix)
		expect(rows[0]?.cells[1]?.tint).toBe(3)
		expect(rows[1]?.cells[2]?.tint).toBe(0)
	})

	it('marks a drone’s row and a case without path', () => {
		const rows = betweenTable('travel', assets, matrix)
		expect(rows[2]?.cells.map((cell) => cell.link?.state ?? null)).toEqual([
			'noRoute',
			'noRoute',
			null,
		])
		expect(rows[0]?.cells[2]?.link?.state).toBe('noPath')
		expect(rows[0]?.cells[2]?.tint).toBe(0)
	})

	it('waits for the server before any travel time', () => {
		const rows = betweenTable('travel', assets, null)
		expect(rows[0]?.cells[1]?.link?.state).toBe('pending')
	})

	it('measures as the crow flies without the server', () => {
		const rows = betweenTable('crow', assets, null)
		expect(rows[0]?.cells[1]?.link?.value).toBeCloseTo(556, -1)
		expect(rows[0]?.cells[1]?.tint).toBe(3)
	})
})

describe('tableCopyText', () => {
	it('copies minutes, tab-separated, with the names on the first row and column', () => {
		const text = tableCopyText(
			betweenTable('travel', assets, matrix),
			'travel',
			'De ↓ vers → (min)',
		)
		expect(text.split('\n')).toEqual([
			'De ↓ vers → (min)\tBinôme Laval\t4x4 Laval\tDrone de veille',
			'Binôme Laval\t\t8\t',
			'4x4 Laval\t9\t\t40',
			'Drone de veille\t\t\t',
		])
	})

	it('copies metres as the crow flies', () => {
		const text = tableCopyText(betweenTable('crow', assets, null), 'crow', 'From ↓ to → (m)')
		const [, first] = text.split('\n')
		expect(first).toMatch(/^Binôme Laval\t\t556\t\d+$/)
	})
})
