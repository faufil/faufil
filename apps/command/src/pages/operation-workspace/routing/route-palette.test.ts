import { describe, expect, it } from 'vitest'

import { ROUTE_PALETTE, nameGoesBelow, repeatsColor, routeColors } from './route-palette'

const ids = (count: number) => Array.from({ length: count }, (_, index) => `asset-${index}`)

describe('routeColors', () => {
	it('gives 14 Moyens 14 different colours, stable from one load to the next', () => {
		const colors = routeColors(ids(14))
		expect(new Set(colors.values()).size).toBe(14)
		expect(routeColors([...ids(14)].reverse())).toEqual(colors)
	})

	it('keeps the first seven colours of the previous palette and never takes the blue', () => {
		expect(ROUTE_PALETTE.slice(0, 7)).toEqual([
			'#008300',
			'#e87ba4',
			'#eda100',
			'#1baf7a',
			'#eb6834',
			'#4a3aa7',
			'#e34948',
		])
		expect(ROUTE_PALETTE).not.toContain('#2a78d6')
	})

	it('repeats the colours from the 15th Moyen on, and flags the second series', () => {
		const colors = routeColors(ids(16))
		const sorted = [...colors.keys()].sort()
		expect(colors.get(sorted[14])).toBe(colors.get(sorted[0]))
		expect(sorted.filter((id) => repeatsColor(colors, id))).toEqual(sorted.slice(14))
	})
})

describe('nameGoesBelow', () => {
	const start = { x: 100, y: 100 }

	it('keeps the name above when no number is near it', () => {
		expect(nameGoesBelow(start, 'Patrouille Romeyer', [{ x: 300, y: 100 }])).toBe(false)
		expect(nameGoesBelow(start, 'Patrouille Romeyer', [{ x: 100, y: 130 }])).toBe(false)
	})

	it('moves the name below when a number sits just above the Moyen', () => {
		expect(nameGoesBelow(start, 'Patrouille Romeyer', [{ x: 100, y: 60 }])).toBe(true)
		expect(nameGoesBelow(start, 'Patrouille Romeyer', [{ x: 140, y: 45 }])).toBe(true)
	})
})
