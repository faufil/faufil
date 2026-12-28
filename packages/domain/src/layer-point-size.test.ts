import { describe, expect, it } from 'vitest'

import { objectPointRadius } from './layer-point-radius'
import {
	type SizeRule,
	attributeSizeRule,
	hasPointGeometry,
	pointRadius,
	sizeRuleSchema,
} from './layer-point-size'
import { resolveStyleRule } from './layer-style-rules'

const rule: Extract<SizeRule, { mode: 'attribute' }> = {
	mode: 'attribute',
	attribute: 'capacite',
	minRadius: 5,
	maxRadius: 40,
	max: 400,
}

const area = (radius: number) => Math.PI * radius * radius

describe('pointRadius', () => {
	it('a value four times larger gives a disc four times larger in area', () => {
		const small = pointRadius(rule, 100)
		const large = pointRadius(rule, 400)
		expect(area(large) / area(small)).toBeCloseTo(4, 6)
		expect(large / small).toBeCloseTo(2, 6)
	})

	it('the largest value takes the large radius, and nothing grows past it', () => {
		expect(pointRadius(rule, 400)).toBe(40)
		expect(pointRadius(rule, 4000)).toBe(40)
	})

	it('a small value takes no less than the small radius', () => {
		expect(pointRadius(rule, 1)).toBe(5)
		expect(pointRadius(rule, 0)).toBe(5)
	})

	it('an absent or negative value takes the small radius', () => {
		expect(pointRadius(rule, null)).toBe(5)
		expect(pointRadius(rule, -50)).toBe(5)
	})

	it('a maximum of zero or less draws every point at the small radius', () => {
		expect(pointRadius({ ...rule, max: 0 }, 12)).toBe(5)
	})
})

describe('objectPointRadius', () => {
	it('reads the attribute of an Objet, decimal comma included', () => {
		expect(objectPointRadius(rule, { capacite: '100' })).toBeCloseTo(20, 6)
		expect(objectPointRadius(rule, { capacite: '100,0' })).toBeCloseTo(20, 6)
	})

	it('an Objet without a number value takes the small radius', () => {
		expect(objectPointRadius(rule, {})).toBe(5)
		expect(objectPointRadius(rule, { capacite: 'n/a' })).toBe(5)
	})

	it('« Fixe » has no radius: the point stays a square', () => {
		expect(objectPointRadius({ mode: 'fixed' }, { capacite: '100' })).toBeNull()
	})
})

describe('attributeSizeRule', () => {
	it('starts from 5 to 22 px and the attribute maximum', () => {
		expect(attributeSizeRule('capacite', 400, undefined)).toEqual({
			mode: 'attribute',
			attribute: 'capacite',
			minRadius: 5,
			maxRadius: 22,
			max: 400,
		})
	})

	it('keeps the radii already chosen when the attribute changes', () => {
		expect(attributeSizeRule('population', 9000, rule)).toEqual({
			...rule,
			attribute: 'population',
			max: 9000,
		})
	})

	it('an attribute without a known maximum gives every point the small radius', () => {
		expect(attributeSizeRule('capacite', null, undefined).max).toBe(0)
	})
})

describe('sizeRuleSchema', () => {
	it('refuses a radius over 40 px, or a small radius above the large one', () => {
		expect(sizeRuleSchema.safeParse({ ...rule, maxRadius: 41 }).success).toBe(false)
		expect(sizeRuleSchema.safeParse({ ...rule, minRadius: 30, maxRadius: 20 }).success).toBe(false)
		expect(sizeRuleSchema.safeParse(rule).success).toBe(true)
	})

	it('is inherited from the parent Calque like the label', () => {
		const layers = [
			{ id: 'root', parentLayerId: null, styleRules: { size: rule } },
			{ id: 'child', parentLayerId: 'root', styleRules: null },
		]
		expect(resolveStyleRule(layers, 'child', 'size')).toEqual(rule)
		expect(resolveStyleRule([], 'none', 'size')).toEqual({ mode: 'fixed' })
	})
})

describe('hasPointGeometry', () => {
	const metadata = (geometries: (string | undefined)[]) => ({
		tilestats: { layers: geometries.map((geometry, i) => ({ layer: `l${i}`, geometry })) },
	})

	it('a Calque lié with a point layer, or one GDAL did not describe, offers the size', () => {
		expect(hasPointGeometry(metadata(['Polygon', 'Point']))).toBe(true)
		expect(hasPointGeometry(metadata(['Polygon', undefined]))).toBe(true)
		expect(hasPointGeometry({})).toBe(true)
	})

	it('a Calque lié of polygons and lines only does not', () => {
		expect(hasPointGeometry(metadata(['Polygon', 'LineString']))).toBe(false)
	})
})
