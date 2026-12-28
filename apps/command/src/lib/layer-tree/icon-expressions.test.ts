import { ICON_POINT_RADIUS, type IconRule, type SizeRule, objectPointMarker } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { linkedPointStyle } from './icon-expressions'
import { pointIconImageId } from './point-icon-image'

// A Calque lié's points must look like the same Objets de calque would:
// the expressions give what objectPointMarker gives. A small evaluator for the
// operators they use stands in for MapLibre.
type Value = string | number | boolean | null
type At = (index: number) => Value
const num = (at: At, index: number) => Number(at(index))

const OPERATORS: Record<
	string,
	(at: At, args: unknown[], properties: Record<string, unknown>) => Value
> = {
	literal: (_, args) => args[0] as Value,
	get: (_, args, properties) => (properties[args[0] as string] as Value) ?? null,
	coalesce: (at) => at(0) ?? at(1),
	'to-string': (at) => String(at(0)),
	typeof: (at) => typeof at(0),
	'==': (at) => at(0) === at(1),
	'!=': (at) => at(0) !== at(1),
	'>=': (at) => num(at, 0) >= num(at, 1),
	all: (at, args) => args.every((_, index) => at(index)),
	case: (at) => (at(0) ? at(1) : at(2)),
	max: (at) => Math.max(num(at, 0), num(at, 1)),
	min: (at) => Math.min(num(at, 0), num(at, 1)),
	'*': (at) => num(at, 0) * num(at, 1),
	'/': (at) => num(at, 0) / num(at, 1),
	sqrt: (at) => Math.sqrt(num(at, 0)),
	match: (at, args) => {
		const input = at(0)
		for (let index = 1; index < args.length - 1; index += 2) {
			if (args[index] === input) return at(index + 1)
		}
		return at(args.length - 1)
	},
}

function evaluate(expression: unknown, properties: Record<string, unknown>): Value {
	if (!Array.isArray(expression)) return expression as Value
	const [operator, ...args] = expression as [string, ...unknown[]]
	const apply = OPERATORS[operator]
	if (!apply) throw new Error(`operator ${operator}`)
	return apply((index) => evaluate(args[index], properties), args, properties)
}

const byType: IconRule = {
	mode: 'classes',
	attribute: 'type',
	classes: [
		{ value: 'hôpital', icon: 'Hospital' },
		{ value: 'parking', icon: 'ParkingCircle' },
		{ value: 'restaurant', icon: 'Utensils' },
		{ value: 'gare', icon: null },
		{ value: 'ancien', icon: 'IconRemovedSince' },
	],
	other: null,
}

function linkedPoint(size: SizeRule, rule: IconRule, properties: Record<string, unknown>) {
	const style = linkedPointStyle(size, rule)
	const shown = style.icon !== null && evaluate(style.iconFilter, properties)
	return {
		radius: evaluate(style.radius, properties),
		icon: shown ? evaluate(style.icon, properties) : null,
	}
}

describe('linkedPointStyle', () => {
	const fixed: SizeRule = { mode: 'fixed' }

	it('gives a Calque lié the icons an Objet de calque would get', () => {
		for (const type of ['hôpital', 'parking', 'restaurant']) {
			const marker = objectPointMarker({ size: fixed, icon: byType }, { type })
			expect(linkedPoint(fixed, byType, { type })).toEqual({
				radius: ICON_POINT_RADIUS,
				icon: marker.icon && pointIconImageId(marker.icon),
			})
		}
	})

	it('a value without an icon, an icon removed, no value: the simple point', () => {
		for (const properties of [{ type: 'gare' }, { type: 'ancien' }, {}, { type: 'autre' }]) {
			expect(linkedPoint(fixed, byType, properties)).toEqual({ radius: 5, icon: null })
		}
	})

	it('a point sized by an attribute drops its icon when too small', () => {
		const size: SizeRule = {
			mode: 'attribute',
			attribute: 'lits',
			minRadius: 4,
			maxRadius: 30,
			max: 900,
		}
		expect(linkedPoint(size, byType, { type: 'hôpital', lits: 900 })).toEqual({
			radius: 30,
			icon: 'layer-icon-Hospital',
		})
		expect(linkedPoint(size, byType, { type: 'hôpital', lits: 1 }).icon).toBeNull()
	})

	it('« Aucune » draws no icon layer at all', () => {
		expect(linkedPointStyle(fixed, { mode: 'none' }).icon).toBeNull()
		expect(linkedPoint(fixed, { mode: 'fixed', icon: 'Flag' }, {})).toEqual({
			radius: ICON_POINT_RADIUS,
			icon: 'layer-icon-Flag',
		})
	})
})
