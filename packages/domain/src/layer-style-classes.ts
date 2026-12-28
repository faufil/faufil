import { type LayerStyle, type LayerStyleOverrides, resolveLayerStyle } from './layer'
import { type ColorRule, MAX_ATTRIBUTE_CLASSES, type OpacityRule } from './layer-class-rules'
import { numberOutput, numberShare } from './layer-number-steps'
import type { LayerStyleRules } from './layer-style-rules'

// Color and fill opacity by class of a text attribute.
// Priority: a value set by hand on the Objet, then the nearest Calque that says
// something about the property (a rule, or its own fixed value), then the
// default. An Objet without a value for the attribute takes the fixed value
// (« Sans valeur »); a value no class lists takes `other` (« Autres »).

interface ClassedLayerNode extends LayerStyleOverrides {
	id: string
	parentLayerId: string | null
	styleRules: LayerStyleRules | null
}

export type ClassedProperty = 'color' | 'opacity'
type ClassRule<K extends ClassedProperty> = K extends 'color' ? ColorRule : OpacityRule

const FIXED_FIELD = { color: 'color', opacity: 'fillOpacity' } as const

// The rule a Calque's Objets follow for `key`. A Calque with its own fixed
// value (color or fill opacity set) stops a parent's classes, like a rule does.
export function resolveClassRule<K extends ClassedProperty>(
	layers: ClassedLayerNode[],
	layerId: string,
	key: K,
): ClassRule<K> {
	const byId = new Map(layers.map((layer) => [layer.id, layer]))
	const seen = new Set<string>()
	let cursor = byId.get(layerId)
	while (cursor && !seen.has(cursor.id)) {
		seen.add(cursor.id)
		const rule = cursor.styleRules?.[key]
		if (rule !== undefined) return rule as ClassRule<K>
		if (cursor[FIXED_FIELD[key]] !== null) break
		cursor = cursor.parentLayerId ? byId.get(cursor.parentLayerId) : undefined
	}
	return { mode: 'fixed' } as ClassRule<K>
}

// Which class an Objet falls in: its index, « Autres », or « Sans valeur ».
export type ClassMatch = number | 'other' | 'none'

export function matchClass(
	rule: { attribute: string; classes: { value: string }[] },
	properties: Record<string, string>,
): ClassMatch {
	const value = properties[rule.attribute]
	if (value === undefined || value.trim() === '') return 'none'
	const index = rule.classes.findIndex((entry) => entry.value === value)
	return index >= 0 ? index : 'other'
}

function classedValue<T>(match: ClassMatch, values: { classes: T[]; other: T }, fixed: T): T {
	if (match === 'none') return fixed
	if (match === 'other') return values.other
	return values.classes[match] ?? values.other
}

// The classes of a text attribute: its eight most frequent values (`values`
// comes most frequent first). « Recalculer » passes the classes in place: a value
// already known keeps its color, the others take the next palette color not yet
// used. The palette is the Calques' one, without red or blue.
export function buildColorClasses(
	values: string[],
	known: { value: string; color: string }[],
	palette: readonly string[],
): { value: string; color: string }[] {
	const top = values.filter((value) => value.trim() !== '').slice(0, MAX_ATTRIBUTE_CLASSES)
	const knownColor = new Map(known.map((entry) => [entry.value, entry.color]))
	const used = new Set(top.flatMap((value) => knownColor.get(value) ?? []))
	const free = palette.filter((color) => !used.has(color))
	let next = 0
	return top.map((value) => {
		const color = knownColor.get(value) ?? free[next] ?? palette[next % palette.length]
		if (!knownColor.has(value)) next += 1
		return { value, color: color as string }
	})
}

// Same for opacity: a new class starts at the Calque's fixed opacity.
export function buildOpacityClasses(
	values: string[],
	known: { value: string; opacity: number }[],
	fixedOpacity: number,
): { value: string; opacity: number }[] {
	const knownOpacity = new Map(known.map((entry) => [entry.value, entry.opacity]))
	return values
		.filter((value) => value.trim() !== '')
		.slice(0, MAX_ATTRIBUTE_CLASSES)
		.map((value) => ({ value, opacity: knownOpacity.get(value) ?? fixedOpacity }))
}

interface StyledObject extends LayerStyleOverrides {
	layerId: string
	properties: Record<string, string>
}

function colorOf(rule: ColorRule, properties: Record<string, string>, fixed: string): string {
	if (rule.mode === 'fixed') return fixed
	if (rule.mode === 'classes') {
		const values = { classes: rule.classes.map((entry) => entry.color), other: rule.other }
		return classedValue(matchClass(rule, properties), values, fixed)
	}
	const share = numberShare(rule, properties)
	return share === null ? fixed : String(numberOutput(rule, share))
}

function opacityOf(rule: OpacityRule, properties: Record<string, string>, fixed: number): number {
	if (rule.mode === 'fixed') return fixed
	if (rule.mode === 'classes') {
		const values = { classes: rule.classes.map((entry) => entry.opacity), other: rule.other }
		return classedValue(matchClass(rule, properties), values, fixed)
	}
	const share = numberShare(rule, properties)
	return share === null ? fixed : Math.round(Number(numberOutput(rule, share)))
}

// The style an Objet is drawn with, on the map and in the tree.
export function resolveObjectStyle(layers: ClassedLayerNode[], object: StyledObject): LayerStyle {
	const fixed = resolveLayerStyle(layers, object.layerId, object)
	const color = object.color === null ? resolveClassRule(layers, object.layerId, 'color') : null
	const opacity =
		object.fillOpacity === null ? resolveClassRule(layers, object.layerId, 'opacity') : null
	return {
		color: color ? colorOf(color, object.properties, fixed.color) : fixed.color,
		strokeWidth: fixed.strokeWidth,
		fillOpacity: opacity
			? opacityOf(opacity, object.properties, fixed.fillOpacity)
			: fixed.fillOpacity,
	}
}
