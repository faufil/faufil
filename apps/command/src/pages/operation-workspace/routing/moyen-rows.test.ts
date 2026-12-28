import { describe, expect, it } from 'vitest'

import { type MoyenInput, moyenRows, needsPositionHint } from './moyen-rows'

// A Moyen without a known position can't be picked at step 1.
const moyen = (id: string, over: Partial<MoyenInput> = {}): MoyenInput => ({
	id,
	name: id,
	profile: 'pedestrian',
	teamId: null,
	statusId: 's-ok',
	statusCode: 'available',
	statusLabel: 'Disponible',
	...over,
})

const rows = moyenRows(
	[moyen('a'), moyen('b'), moyen('c', { statusCode: 'unavailable' })],
	[],
	new Set(['a']),
)
const [located, missing, paused] = rows

describe('moyenRows and positions', () => {
	it('blocks an available Moyen without a position, a paused one keeps its status', () => {
		expect(rows.map((row) => [row.blocked, row.noPosition])).toEqual([
			[false, false],
			[true, true],
			[true, false],
		])
	})

	it('greys no Moyen for its position while positions are unknown', () => {
		expect(moyenRows([moyen('a')], [], null)[0]).toMatchObject({
			blocked: false,
			noPosition: false,
		})
	})
})

describe('needsPositionHint', () => {
	it('shows when no Moyen is available and one lacks a position', () => {
		expect(needsPositionHint([missing, paused], new Set())).toBe(true)
	})

	it('shows when the ticked Moyen lacks a position', () => {
		expect(needsPositionHint(rows, new Set(['b']))).toBe(true)
	})

	it('stays hidden while a Moyen is retained, or when none lacks a position', () => {
		expect(needsPositionHint(rows, new Set(['a', 'b']))).toBe(false)
		expect(needsPositionHint(rows, new Set())).toBe(false)
		expect(needsPositionHint([paused], new Set())).toBe(false)
		expect(needsPositionHint([located], new Set())).toBe(false)
	})
})
