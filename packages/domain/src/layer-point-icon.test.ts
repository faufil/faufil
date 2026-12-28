import { describe, expect, it } from 'vitest'

import {
	ICON_POINT_RADIUS,
	type IconRule,
	MIN_ICON_RADIUS,
	buildIconClasses,
	iconClassRule,
	iconRuleSchema,
} from './layer-point-icon'
import { objectPointIcon, objectPointMarker } from './layer-point-marker'
import type { SizeRule } from './layer-point-size'
import { type LayerStyleRules, layerStyleRulesSchema, resolveStyleRule } from './layer-style-rules'

const byType: IconRule = {
	mode: 'classes',
	attribute: 'type',
	classes: [
		{ value: 'hôpital', icon: 'Hospital' },
		{ value: 'parking', icon: 'ParkingCircle' },
		{ value: 'restaurant', icon: 'Utensils' },
		{ value: 'école', icon: null },
	],
	other: null,
}
const fixedSize: SizeRule = { mode: 'fixed' }

describe('objectPointIcon', () => {
	it('gives each class its own icon', () => {
		expect(objectPointIcon(byType, { type: 'hôpital' })).toBe('Hospital')
		expect(objectPointIcon(byType, { type: 'parking' })).toBe('ParkingCircle')
		expect(objectPointIcon(byType, { type: 'restaurant' })).toBe('Utensils')
	})

	it('a value without an icon, or no value at all, has none', () => {
		expect(objectPointIcon(byType, { type: 'école' })).toBeNull()
		expect(objectPointIcon(byType, { type: '' })).toBeNull()
		expect(objectPointIcon(byType, {})).toBeNull()
	})

	it('« Autres » takes the icon set for it', () => {
		expect(objectPointIcon(byType, { type: 'pharmacie' })).toBeNull()
		expect(objectPointIcon({ ...byType, other: 'MapPin' }, { type: 'pharmacie' })).toBe('MapPin')
	})

	it('« Fixe » gives every point the same icon, « Aucune » none', () => {
		expect(objectPointIcon({ mode: 'fixed', icon: 'Flag' }, {})).toBe('Flag')
		expect(objectPointIcon({ mode: 'none' }, { type: 'hôpital' })).toBeNull()
	})

	it('an icon removed from the catalog still parses, and draws nothing', () => {
		const removed: IconRule = {
			mode: 'classes',
			attribute: 'type',
			classes: [{ value: 'hôpital', icon: 'RetiredIcon' }],
			other: 'AlsoGone',
		}
		expect(iconRuleSchema.safeParse(removed).success).toBe(true)
		expect(objectPointIcon(removed, { type: 'hôpital' })).toBeNull()
		expect(objectPointIcon(removed, { type: 'autre' })).toBeNull()
		expect(objectPointIcon({ mode: 'fixed', icon: 'RetiredIcon' }, {})).toBeNull()
	})
})

describe('objectPointMarker', () => {
	it('a fixed-size point with an icon becomes a disc wide enough to read it', () => {
		expect(objectPointMarker({ size: fixedSize, icon: byType }, { type: 'parking' })).toEqual({
			radius: ICON_POINT_RADIUS,
			icon: 'ParkingCircle',
		})
	})

	it('a point without an icon keeps the simple shape', () => {
		expect(objectPointMarker({ size: fixedSize, icon: byType }, { type: 'école' })).toEqual({
			radius: null,
			icon: null,
		})
	})

	it('a point sized by an attribute keeps its radius, and loses its icon when too small', () => {
		const size: SizeRule = {
			mode: 'attribute',
			attribute: 'lits',
			minRadius: 4,
			maxRadius: 30,
			max: 900,
		}
		const large = objectPointMarker({ size, icon: byType }, { type: 'hôpital', lits: '900' })
		expect(large).toEqual({ radius: 30, icon: 'Hospital' })
		const small = objectPointMarker({ size, icon: byType }, { type: 'hôpital', lits: '1' })
		expect(small.radius).toBeLessThan(MIN_ICON_RADIUS)
		expect(small.icon).toBeNull()
	})
})

describe('icon classes', () => {
	it('takes the eight most frequent values, none with an icon by default', () => {
		const values = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']
		const classes = buildIconClasses(values, [])
		expect(classes.map((entry) => entry.value)).toEqual(values.slice(0, 8))
		expect(classes.every((entry) => entry.icon === null)).toBe(true)
	})

	it('« Recalculer » keeps the icons already chosen for that attribute', () => {
		const rule = iconClassRule('type', ['parking', 'gare'], byType)
		expect(rule.classes).toEqual([
			{ value: 'parking', icon: 'ParkingCircle' },
			{ value: 'gare', icon: null },
		])
		const other = iconClassRule('nature', ['parking'], byType)
		expect(other.classes).toEqual([{ value: 'parking', icon: null }])
	})

	it('is a style rule of its own, inherited by the sub-Calques', () => {
		const rules: LayerStyleRules = { icon: { mode: 'fixed', icon: 'Flag' } }
		expect(layerStyleRulesSchema.parse(rules)).toEqual(rules)
		const layers = [
			{ id: 'root', parentLayerId: null, styleRules: rules },
			{ id: 'child', parentLayerId: 'root', styleRules: null },
			{ id: 'alone', parentLayerId: null, styleRules: null },
		]
		expect(resolveStyleRule(layers, 'child', 'icon')).toEqual({ mode: 'fixed', icon: 'Flag' })
		expect(resolveStyleRule(layers, 'alone', 'icon')).toEqual({ mode: 'none' })
	})
})
