import { type ColorRule, type OpacityRule, resolveObjectStyle } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { colorExpression, opacityExpression } from './class-expressions'

// A Calque lié's objects are classed by MapLibre: the expression must
// give what resolveObjectStyle gives an Objet de calque. A small evaluator for
// the operators the expression uses stands in for MapLibre.
type Value = string | number | null
function evaluate(expression: unknown, properties: Record<string, unknown>): Value {
	if (!Array.isArray(expression)) return expression as Value
	const [operator, ...args] = expression as [string, ...unknown[]]
	const at = (index: number) => evaluate(args[index], properties)
	switch (operator) {
		case 'get':
			return (properties[args[0] as string] as Value) ?? null
		case 'coalesce':
			return at(0) ?? at(1)
		case 'to-string':
			return String(at(0))
		case '==':
			return at(0) === at(1) ? 1 : 0
		case 'case':
			return at(0) ? at(1) : at(2)
		case 'match': {
			const input = at(0)
			for (let index = 1; index < args.length - 1; index += 2) {
				if (args[index] === input) return at(index + 1)
			}
			return at(args.length - 1)
		}
		default:
			throw new Error(`unexpected operator ${operator}`)
	}
}

const COLOR: ColorRule = {
	mode: 'classes',
	attribute: 'type',
	classes: [
		{ value: 'Citerne', color: '#0f766e' },
		{ value: 'Poteau', color: '#9a5b0f' },
		{ value: 'Bassin', color: '#2563eb' },
	],
	other: '#a8a29e',
}
const OPACITY: OpacityRule = {
	mode: 'classes',
	attribute: 'etat',
	classes: [{ value: 'hors service', opacity: 10 }],
	other: 80,
}
const layers = [
	{
		id: 'l',
		parentLayerId: null,
		color: '#6d4bb0',
		strokeWidth: null,
		fillOpacity: 40,
		styleRules: { color: COLOR, opacity: OPACITY },
	},
]

describe('class expressions of a Calque lié', () => {
	const cases: Record<string, string>[] = [
		{ type: 'Citerne', etat: 'hors service' },
		{ type: 'Poteau', etat: 'ok' },
		{ type: 'Bassin' },
		{ type: 'Puits', etat: 'ok' },
		{},
	]

	it.each(cases)('the same color and opacity as an Objet (%o)', (properties) => {
		const expected = resolveObjectStyle(layers, {
			layerId: 'l',
			properties,
			color: null,
			strokeWidth: null,
			fillOpacity: null,
		})
		expect(evaluate(colorExpression(COLOR, '#6d4bb0'), properties)).toBe(expected.color)
		expect(evaluate(opacityExpression(OPACITY, 40), properties)).toBe(expected.fillOpacity / 100)
	})

	it('a number in the tiles matches the class written as text', () => {
		const rule: ColorRule = {
			...COLOR,
			attribute: 'code',
			classes: [{ value: '12', color: '#111111' }],
		}
		expect(evaluate(colorExpression(rule, '#6d4bb0'), { code: 12 })).toBe('#111111')
	})

	it('« Fixe » is the plain value', () => {
		expect(colorExpression({ mode: 'fixed' }, '#6d4bb0')).toBe('#6d4bb0')
		expect(opacityExpression({ mode: 'fixed' }, 40)).toBe(0.4)
	})
})
