import { describe, expect, it } from 'vitest'

import {
	EMPTY_PERIMETER_DRAFT,
	formatPerimeterSize,
	insetPerimeter,
	parsePerimeterDraft,
	roundPerimeter,
	toPerimeterDraft,
} from './perimeter-draft'

const DIE = { west: 5.3, south: 44.7, east: 5.46, north: 44.81 }

describe('parsePerimeterDraft', () => {
	it('reads four empty fields as no Périmètre', () => {
		expect(parsePerimeterDraft(EMPTY_PERIMETER_DRAFT)).toEqual({ kind: 'empty' })
	})

	it('accepts a valid rectangle', () => {
		expect(parsePerimeterDraft(toPerimeterDraft(DIE))).toEqual({ kind: 'valid', perimeter: DIE })
	})

	it('names a missing or unreadable field', () => {
		expect(parsePerimeterDraft({ ...toPerimeterDraft(DIE), north: '' })).toEqual({
			kind: 'invalid',
			error: 'incomplete',
		})
		expect(parsePerimeterDraft({ ...toPerimeterDraft(DIE), north: 'abc' })).toEqual({
			kind: 'invalid',
			error: 'incomplete',
		})
	})

	it('names a West bound east of the East bound', () => {
		expect(parsePerimeterDraft({ ...toPerimeterDraft(DIE), west: '5.5' })).toEqual({
			kind: 'invalid',
			error: 'westEast',
		})
	})

	it('names a South bound north of the North bound', () => {
		expect(parsePerimeterDraft({ ...toPerimeterDraft(DIE), south: '45' })).toEqual({
			kind: 'invalid',
			error: 'southNorth',
		})
	})

	it('names a value outside the globe', () => {
		expect(parsePerimeterDraft({ ...toPerimeterDraft(DIE), north: '91' })).toEqual({
			kind: 'invalid',
			error: 'outOfRange',
		})
	})

	it('names a frame larger than the server accepts', () => {
		expect(parsePerimeterDraft({ west: '0', south: '40', east: '30', north: '41' })).toEqual({
			kind: 'invalid',
			error: 'tooLarge',
		})
	})
})

describe('formatPerimeterSize', () => {
	it('formats a size with the locale', () => {
		expect(formatPerimeterSize(DIE, 'fr')).toBe('13 × 12 km')
		expect(formatPerimeterSize({ west: 5.3, south: 44.7, east: 5.33, north: 44.72 }, 'fr')).toBe(
			'2,4 × 2,2 km',
		)
	})
})

describe('insetPerimeter', () => {
	it('keeps the middle of the view', () => {
		expect(insetPerimeter({ west: 0, south: 0, east: 10, north: 10 })).toEqual({
			west: 2,
			south: 2,
			east: 8,
			north: 8,
		})
	})
})

describe('roundPerimeter', () => {
	it('keeps five decimals', () => {
		expect(roundPerimeter({ west: 5.123456789, south: 1, east: 6, north: 2 }).west).toBe(5.12346)
	})
})
