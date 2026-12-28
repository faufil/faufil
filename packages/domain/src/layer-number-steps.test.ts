import { describe, expect, it } from 'vitest'

import type { ColorRule, OpacityRule } from './layer-class-rules'
import {
	COLOR_RAMPS,
	DEFAULT_COLOR_RAMP,
	countSteps,
	equalCountSteps,
	gradientShare,
	rampColor,
	stepIndex,
	summarizeNumberSteps,
	withBreak,
} from './layer-number-steps'
import { resolveObjectStyle } from './layer-style-classes'

describe('equalCountSteps', () => {
	it('one extreme value does not crush the others: five steps of about 100 objects', () => {
		const values = [...Array.from({ length: 500 }, (_, i) => i * 9.9), 500_000]
		const { breaks, counts } = equalCountSteps(values, 5)
		expect(breaks).toHaveLength(6)
		expect(breaks[0]).toBe(0)
		expect(breaks[5]).toBe(500_000)
		for (const count of counts) expect(count).toBeGreaterThanOrEqual(99)
		for (const count of counts) expect(count).toBeLessThanOrEqual(102)
		expect(counts.reduce((a, b) => a + b, 0)).toBe(501)
	})

	it('decimal and negative values', () => {
		const values = [-3.5, -1.25, 0, 0.5, 2.75, 4.1]
		const { breaks, counts } = equalCountSteps(values, 3)
		expect(breaks).toEqual([-3.5, 0, 2.75, 4.1])
		expect(counts).toEqual([2, 2, 2])
	})

	it('fewer distinct values than steps gives fewer steps', () => {
		const { breaks, counts } = equalCountSteps([1, 1, 2, 2, 2, 3], 5)
		expect(breaks).toEqual([1, 2, 3, 3])
		expect(counts).toEqual([2, 3, 1])
	})

	it('all values equal: one step', () => {
		const { breaks, counts } = equalCountSteps([7, 7, 7], 5)
		expect(breaks).toEqual([7, 7])
		expect(counts).toEqual([3])
	})

	it('no value: no step', () => {
		expect(equalCountSteps([], 5)).toEqual({ breaks: [], counts: [] })
	})

	it('a large set gives the same steps as a small one of the same distribution', () => {
		const small = Array.from({ length: 400 }, (_, i) => (i * 37) % 1000)
		const large = small.flatMap((value) => [value, value, value, value, value, value])
		for (let count = 2; count <= 9; count += 1) {
			expect(equalCountSteps(large, count).breaks).toEqual(equalCountSteps(small, count).breaks)
		}
	})
})

describe('stepIndex and countSteps', () => {
	const breaks = [0, 10, 20, 30]
	it('a value goes in the step whose lower bound it reaches, outside values in the end steps', () => {
		expect(stepIndex(breaks, -5)).toBe(0)
		expect(stepIndex(breaks, 0)).toBe(0)
		expect(stepIndex(breaks, 9.99)).toBe(0)
		expect(stepIndex(breaks, 10)).toBe(1)
		expect(stepIndex(breaks, 30)).toBe(2)
		expect(stepIndex(breaks, 99)).toBe(2)
	})

	it('moving a bound moves the counts', () => {
		const values = [1, 5, 12, 15, 25, 29]
		expect(countSteps(breaks, values)).toEqual([2, 2, 2])
		const moved = withBreak(breaks, 1, 13)
		expect(moved).toEqual([0, 13, 20, 30])
		expect(countSteps(moved, values)).toEqual([3, 1, 2])
	})

	it('a bound stays between its neighbours', () => {
		expect(withBreak([0, 10, 20, 30], 1, 25)).toEqual([0, 20, 20, 30])
		expect(withBreak([0, 10, 20, 30], 2, -4)).toEqual([0, 10, 10, 30])
	})
})

describe('ramps', () => {
	it('violet is the default, red is offered last', () => {
		expect(DEFAULT_COLOR_RAMP).toBe('violet')
		expect(COLOR_RAMPS.map((ramp) => ramp.key)).toEqual(['violet', 'ocre', 'teal', 'blue', 'red'])
	})

	it('goes from light to dark', () => {
		const ramp = COLOR_RAMPS[0]
		expect(rampColor('violet', 0)).toBe(ramp?.light)
		expect(rampColor('violet', 1)).toBe(ramp?.dark)
		expect(rampColor('violet', 0.5)).not.toBe(ramp?.light)
	})

	it('a continuous gradient holds the color of the bound beyond it', () => {
		expect(gradientShare(0, 100, -10)).toBe(0)
		expect(gradientShare(0, 100, 50)).toBe(0.5)
		expect(gradientShare(0, 100, 300)).toBe(1)
		expect(gradientShare(5, 5, 5)).toBe(1)
	})
})

describe('resolveObjectStyle with a number attribute', () => {
	const node = (styleRules: { color?: ColorRule; opacity?: OpacityRule }) => ({
		id: 'l',
		parentLayerId: null,
		styleRules,
		color: '#6d4bb0',
		strokeWidth: null,
		fillOpacity: 30,
	})
	const object = (value: string | undefined) => ({
		layerId: 'l',
		properties: (value === undefined ? {} : { nids: value }) as Record<string, string>,
		color: null,
		strokeWidth: null,
		fillOpacity: null,
	})
	const steps: ColorRule = {
		mode: 'steps',
		attribute: 'nids',
		ramp: 'teal',
		breaks: [0, 10, 20],
		count: 2,
	}

	it('a step takes its ramp color, a missing value the fixed one', () => {
		const layers = [node({ color: steps })]
		expect(resolveObjectStyle(layers, object('3')).color).toBe(rampColor('teal', 0))
		expect(resolveObjectStyle(layers, object('15,5')).color).toBe(rampColor('teal', 1))
		expect(resolveObjectStyle(layers, object(undefined)).color).toBe('#6d4bb0')
		expect(resolveObjectStyle(layers, object('abc')).color).toBe('#6d4bb0')
	})

	it('opacity steps run between two percentages', () => {
		const rule: OpacityRule = {
			mode: 'steps',
			attribute: 'nids',
			from: 20,
			to: 80,
			breaks: [0, 10, 20, 30],
			count: 3,
		}
		const layers = [node({ opacity: rule })]
		expect(resolveObjectStyle(layers, object('1')).fillOpacity).toBe(20)
		expect(resolveObjectStyle(layers, object('15')).fillOpacity).toBe(50)
		expect(resolveObjectStyle(layers, object('25')).fillOpacity).toBe(80)
	})

	it('a gradient interpolates and holds beyond its bounds', () => {
		const rule: OpacityRule = {
			mode: 'gradient',
			attribute: 'nids',
			from: 0,
			to: 100,
			min: 0,
			max: 10,
		}
		const layers = [node({ opacity: rule })]
		expect(resolveObjectStyle(layers, object('5')).fillOpacity).toBe(50)
		expect(resolveObjectStyle(layers, object('50')).fillOpacity).toBe(100)
	})
})

describe('summarizeNumberSteps', () => {
	it('keeps the steps of every count for each number attribute, not for text ones', () => {
		const objects = Array.from({ length: 30 }, (_, i) => ({
			properties: { pop: String(i), name: `n${i}`, empty: '' },
		}))
		const summary = summarizeNumberSteps(objects)
		expect(Object.keys(summary)).toEqual(['pop'])
		expect(Object.keys(summary.pop ?? {})).toEqual(['2', '3', '4', '5', '6', '7', '8', '9'])
		expect(summary.pop?.['5']).toEqual(
			equalCountSteps(
				Array.from({ length: 30 }, (_, i) => i),
				5,
			),
		)
	})
})
