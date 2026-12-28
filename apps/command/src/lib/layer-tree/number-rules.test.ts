import {
	type ColorRule,
	type LayerAttribute,
	type OpacityRule,
	equalCountSteps,
	rampColor,
	resolveObjectStyle,
} from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { colorExpression, opacityExpression } from './class-expressions'
import { linkNumberSource, numberRule, objectsNumberSource } from './number-rules'
import type { WireLayerTree } from './types'

function tree(values: (string | undefined)[]): WireLayerTree {
	const layer = { id: 'l', parentLayerId: null, styleRules: null }
	return {
		layers: [layer],
		features: values.map((value, index) => ({
			id: `f${index}`,
			layerId: 'l',
			properties: value === undefined ? {} : { nids: value },
		})),
		sources: [],
	} as unknown as WireLayerTree
}

describe('numberRule', () => {
	const source = objectsNumberSource(
		tree(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', undefined]),
		'l',
	)

	it('defaults to five equal-count steps on the violet ramp', () => {
		const rule = numberRule('color', 'nids', source, undefined)
		expect(rule).toEqual({
			mode: 'steps',
			attribute: 'nids',
			ramp: 'violet',
			breaks: [1, 3, 5, 7, 9, 10],
			count: 5,
		})
		expect(source.counts('nids', [1, 3, 5, 7, 9, 10])).toEqual([2, 2, 2, 2, 2])
		expect(source.none('nids')).toBe(1)
	})

	it('a moved bound changes the counts', () => {
		expect(source.counts('nids', [1, 3, 6, 7, 9, 10])).toEqual([2, 3, 1, 2, 2])
	})

	it('keeps the ramp, switches to a gradient between min and max', () => {
		const previous: ColorRule = {
			mode: 'steps',
			attribute: 'nids',
			ramp: 'red',
			breaks: [1, 5, 10],
			count: 2,
		}
		expect(numberRule('color', 'nids', source, previous, { mode: 'gradient' })).toEqual({
			mode: 'gradient',
			attribute: 'nids',
			ramp: 'red',
			min: 1,
			max: 10,
		})
		// « Recalculer » keeps the number of steps.
		expect(numberRule('color', 'nids', source, previous)).toMatchObject({ breaks: [1, 6, 10] })
	})

	it('opacity runs between two percentages', () => {
		expect(numberRule('opacity', 'nids', source, undefined, { count: 2 })).toEqual({
			mode: 'steps',
			attribute: 'nids',
			from: 20,
			to: 90,
			breaks: [1, 6, 10],
			count: 2,
		})
	})

	it('« Recalculer » keeps the count asked for when equal values merged steps', () => {
		const tied = objectsNumberSource(tree(['1', '1', '1', '1', '2', '3']), 'l')
		const first = numberRule('color', 'nids', tied, undefined)
		expect(first).toMatchObject({ breaks: [1, 2, 3, 3], count: 5 })
		expect(numberRule('color', 'nids', tied, first ?? undefined)).toEqual(first)
	})

	it('an older Calque lié without steps only offers the gradient, from its tilestats', () => {
		const attributes: LayerAttribute[] = [
			{ key: 'nids', kind: 'number', values: [], min: 0, max: 118, truncated: false },
		]
		const old = linkNumberSource(null, attributes)
		expect(numberRule('color', 'nids', old, undefined)).toMatchObject({
			mode: 'gradient',
			min: 0,
			max: 118,
		})
	})

	it('a Calque lié gets the server steps, and counts while the bounds are unmoved', () => {
		const steps = equalCountSteps([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5)
		const linked = linkNumberSource({ nids: { '5': steps } }, [])
		expect(numberRule('color', 'nids', linked, undefined)).toMatchObject({ breaks: steps.breaks })
		expect(linked.counts('nids', steps.breaks)).toEqual(steps.counts)
		expect(linked.counts('nids', [1, 4, 5, 7, 9, 10])).toBeNull()
	})

	it('a Calque lié finds its counts by bounds, whichever count gave them', () => {
		const merged = { breaks: [1, 2, 3, 3], counts: [4, 1, 1] }
		const linked = linkNumberSource({ nids: { '5': merged, '3': merged } }, [])
		expect(linked.counts('nids', [1, 2, 3, 3])).toEqual([4, 1, 1])
		expect(linked.counts('nids', [1, 2, 3])).toBeNull()
	})
})

// The Calque lié's expression gives what resolveObjectStyle gives an Objet de
// calque. A small evaluator for the operators used stands in for MapLibre.
type Value = string | number | boolean | null
function evaluate(expression: unknown, properties: Record<string, unknown>): Value {
	if (!Array.isArray(expression)) return expression as Value
	const [operator, ...args] = expression as [string, ...unknown[]]
	const at = (index: number) => evaluate(args[index], properties)
	switch (operator) {
		case 'get':
			return (properties[args[0] as string] as Value) ?? null
		case 'typeof':
			return typeof at(0)
		case 'to-number':
			return Number(at(0))
		case '==':
			return at(0) === at(1)
		case 'case':
			return at(0) ? at(1) : at(2)
		case 'step': {
			const input = at(0) as number
			let output = at(1)
			for (let index = 2; index < args.length; index += 2) {
				if (input >= (args[index] as number)) output = at(index + 1)
			}
			return output
		}
		case 'interpolate': {
			const input = at(1) as number
			const [low, from, high, to] = args.slice(2) as [number, Value, number, Value]
			const share = Math.min(1, Math.max(0, (input - low) / (high - low)))
			return typeof from === 'number' ? from + ((to as number) - from) * share : share
		}
		default:
			throw new Error(`unexpected operator ${operator}`)
	}
}

describe('number expressions of a Calque lié', () => {
	const layer = (color: ColorRule, opacity: OpacityRule) => ({
		id: 'l',
		parentLayerId: null,
		styleRules: { color, opacity },
		color: '#4b4540',
		strokeWidth: null,
		fillOpacity: 40,
	})
	const color: ColorRule = {
		mode: 'steps',
		attribute: 'n',
		ramp: 'ocre',
		breaks: [0, 10, 10, 30, 40],
		count: 4,
	}
	const opacity: OpacityRule = {
		mode: 'steps',
		attribute: 'n',
		from: 10,
		to: 70,
		breaks: [0, 10, 20, 30],
		count: 3,
	}

	it('steps match resolveObjectStyle, equal bounds included, a missing value takes the fixed one', () => {
		for (const value of [-5, 0, 9, 10, 15, 30, 35, 100, undefined]) {
			const properties = value === undefined ? {} : { n: value }
			const expected = resolveObjectStyle([layer(color, opacity)], {
				layerId: 'l',
				properties: value === undefined ? {} : { n: String(value) },
				color: null,
				strokeWidth: null,
				fillOpacity: null,
			})
			expect(evaluate(colorExpression(color, '#4b4540'), properties)).toBe(expected.color)
			expect(evaluate(opacityExpression(opacity, 40), properties)).toBeCloseTo(
				expected.fillOpacity / 100,
			)
		}
	})

	it('a gradient holds the end colors beyond its bounds', () => {
		const gradient: ColorRule = { mode: 'gradient', attribute: 'n', ramp: 'teal', min: 0, max: 100 }
		const expression = colorExpression(gradient, '#4b4540')
		expect(evaluate(expression, { n: -1 })).toBe(0)
		expect(evaluate(expression, { n: 1000 })).toBe(1)
		expect(evaluate(expression, {})).toBe('#4b4540')
		expect(colorExpression({ ...gradient, max: 0 }, '#4b4540')).toEqual([
			'case',
			['==', ['typeof', ['get', 'n']], 'number'],
			rampColor('teal', 1),
			'#4b4540',
		])
	})
})
