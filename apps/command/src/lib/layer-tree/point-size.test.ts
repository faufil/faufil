import { pointRadius } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	MIN_HIT_RADIUS,
	linkedPointRadius,
	pickHit,
	sizeExpression,
	sizeSortKey,
} from './point-size'

const rule = {
	mode: 'attribute' as const,
	attribute: 'capacite',
	minRadius: 5,
	maxRadius: 22,
	max: 400,
}

// A small evaluator for the operators the expression uses stands in for
// MapLibre, as in class-expressions.test.ts.
type Value = string | number | null
function evaluate(expression: unknown, properties: Record<string, unknown>): number {
	return Number(run(expression, properties))
}
function run(expression: unknown, properties: Record<string, unknown>): Value {
	if (!Array.isArray(expression)) return expression as Value
	const [operator, ...args] = expression as [string, ...unknown[]]
	const at = (index: number) => run(args[index], properties)
	const num = (index: number) => Number(at(index))
	switch (operator) {
		case 'get':
			return (properties[args[0] as string] as Value) ?? null
		case 'typeof': {
			const value = at(0)
			return value === null ? 'null' : typeof value
		}
		case '==':
			return at(0) === at(1) ? 1 : 0
		case 'case':
			return at(0) ? at(1) : at(2)
		case 'max':
			return Math.max(num(0), num(1))
		case 'min':
			return Math.min(num(0), num(1))
		case '*':
			return num(0) * num(1)
		case '/':
			return num(0) / num(1)
		case '-':
			return num(0) - num(1)
		case 'sqrt':
			return Math.sqrt(num(0))
		default:
			throw new Error(`operator ${operator} not covered`)
	}
}

describe('sizeExpression (Calque lié)', () => {
	it('gives the same radius MapLibre-side as the domain rule', () => {
		for (const value of [0, 3, 25, 100, 399, 400, 9000]) {
			expect(evaluate(sizeExpression(rule), { capacite: value })).toBeCloseTo(
				pointRadius(rule, value),
				6,
			)
		}
	})

	it('an absent, text or negative value takes the small radius', () => {
		expect(evaluate(sizeExpression(rule), {})).toBe(5)
		expect(evaluate(sizeExpression(rule), { capacite: 'n/a' })).toBe(5)
		expect(evaluate(sizeExpression(rule), { capacite: -8 })).toBe(5)
	})

	it('draws the large points under the small ones', () => {
		const key = sizeSortKey(sizeExpression(rule))
		expect(evaluate(key, { capacite: 400 })).toBeLessThan(evaluate(key, { capacite: 25 }))
		expect(sizeExpression({ mode: 'fixed' })).toBe(5)
	})

	it('reads a clicked object the same way', () => {
		expect(linkedPointRadius(rule, { capacite: 400 })).toBe(22)
		expect(linkedPointRadius(rule, { capacite: '400' })).toBe(5)
		expect(linkedPointRadius({ mode: 'fixed' }, {})).toBe(5)
	})
})

type TestHit = { id: string; radius: number; geometry: { type: string; coordinates: unknown } }

function point(id: string, x: number, radius: number): TestHit {
	return { id, radius, geometry: { type: 'Point', coordinates: [x, 0] } }
}

const project = ([x, y]: [number, number]) => ({ x, y })

describe('pickHit', () => {
	it('a small point on top of a large one is the one clicked', () => {
		const large = point('large', 0, 22)
		const small = point('small', 3, 5)
		const hit = pickHit({
			click: { x: 2, y: 0 },
			nearClick: [large, small],
			underClick: [large],
			project,
			radiusOf: (h) => h.radius,
		})
		expect(hit?.id).toBe('small')
	})

	it('the large point stays clickable away from the small one', () => {
		const large = point('large', 0, 22)
		const small = point('small', 3, 5)
		const hit = pickHit({
			click: { x: -18, y: 0 },
			nearClick: [large, small],
			underClick: [large],
			project,
			radiusOf: (h) => h.radius,
		})
		expect(hit?.id).toBe('large')
	})

	it('a small point is clickable a little outside its disc, not further', () => {
		const small = point('small', 0, 3)
		const args = { nearClick: [small], underClick: [], project, radiusOf: (h: TestHit) => h.radius }
		expect(pickHit({ ...args, click: { x: MIN_HIT_RADIUS, y: 0 } })?.id).toBe('small')
		expect(pickHit({ ...args, click: { x: MIN_HIT_RADIUS + 1, y: 0 } })).toBeUndefined()
	})

	it('without a point in reach, the polygon under the click', () => {
		const zone = { id: 'zone', radius: 0, geometry: { type: 'Polygon', coordinates: [] } }
		const hit = pickHit({
			click: { x: 0, y: 0 },
			nearClick: [point('far', 30, 5), zone],
			underClick: [zone],
			project,
			radiusOf: (h) => h.radius,
		})
		expect(hit?.id).toBe('zone')
	})
})
