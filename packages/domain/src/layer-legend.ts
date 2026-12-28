import type { IconName } from './icon'
import { type LayerStyleOverrides, collectLayerSubtreeIds, resolveLayerStyle } from './layer'
import type { LayerAttribute } from './layer-attributes'
import type { ColorRule, OpacityRule } from './layer-class-rules'
import { numberOutput, numberShare, stepShare } from './layer-number-steps'
import type { ClassedIconRule } from './layer-point-icon'
import { knownIcon } from './layer-point-marker'
import { type AttributeSizeRule, pointRadius } from './layer-point-size'
import { type ClassMatch, matchClass, resolveClassRule } from './layer-style-classes'
import { type LayerStyleRules, resolveStyleRule } from './layer-style-rules'

// A Calque's legend, read from its style alone: nothing to
// keep in step by hand. Only the properties a Calque sets itself by an attribute
// give a block, so a sub-Calque that inherits its parent's style shows nothing.
// « Autres » and « Sans valeur » appear only when an Objet falls in them.

export type LegendLabel =
	| { kind: 'value'; value: string }
	| { kind: 'range'; from: number; to: number }
	| { kind: 'other' }
	| { kind: 'none' }

// One line: its text, and what marks it (a color, a fill opacity, an icon).
export interface LegendEntry {
	label: LegendLabel
	color: string
	opacity?: number
	icon?: IconName | null
}

export type LegendBlock =
	| { kind: 'list'; attribute: string; entries: LegendEntry[] }
	| {
			kind: 'gradient'
			attribute: string
			// Both ends: colors, or the fixed color at two opacities.
			from: LegendEntry
			to: LegendEntry
			min: number
			max: number
			none: LegendEntry | null
	  }
	| { kind: 'sizes'; attribute: string; discs: { value: number; radius: number }[] }

interface LegendLayer extends LayerStyleOverrides {
	id: string
	parentLayerId: string | null
	styleRules: LayerStyleRules | null
}

interface LegendFeature extends LayerStyleOverrides {
	layerId: string
	properties: Record<string, string>
	geometry: { type: string }
}

export interface LegendInput {
	layers: LegendLayer[]
	features: LegendFeature[]
	layerId: string
	// A Calque lié: its attributes from the PMTiles metadata, in place of Objets.
	// Which Objet has no value is not known there: no « Sans valeur ».
	linkedAttributes?: LayerAttribute[]
}

type ClassedColor = Extract<ColorRule, { mode: 'classes' }>
type NumberRule =
	| Exclude<ColorRule, { mode: 'fixed' | 'classes' }>
	| Exclude<OpacityRule, { mode: 'fixed' | 'classes' }>

// Which of « Autres » and « Sans valeur » some Objet falls in.
interface Presence {
	other: boolean
	none: boolean
}

interface Context {
	input: LegendInput
	color: string
	fillOpacity: number
	subtree: Set<string>
}

// The Objets of the subtree that follow this very rule (a sub-Calque with its
// own rule, or an Objet with its own color, follows something else).
function governed(context: Context, key: 'color' | 'opacity' | 'icon', rule: object) {
	const { layers, features } = context.input
	return features.filter((feature) => {
		if (!context.subtree.has(feature.layerId)) return false
		if (key === 'icon') {
			return (
				feature.geometry.type === 'Point' &&
				resolveStyleRule(layers, feature.layerId, 'icon') === rule
			)
		}
		const own = key === 'color' ? feature.color : feature.fillOpacity
		return own === null && resolveClassRule(layers, feature.layerId, key) === rule
	})
}

function classPresence(
	context: Context,
	key: 'color' | 'opacity' | 'icon',
	rule: { attribute: string; classes: { value: string }[] },
): Presence {
	const linked = context.input.linkedAttributes
	if (linked) {
		const attribute = linked.find((entry) => entry.key === rule.attribute)
		const listed = new Set(rule.classes.map((entry) => entry.value))
		const other =
			!!attribute && (attribute.truncated || attribute.values.some((value) => !listed.has(value)))
		return { other, none: false }
	}
	const matches = new Set<ClassMatch>(
		governed(context, key, rule).map((feature) => matchClass(rule, feature.properties)),
	)
	return { other: matches.has('other'), none: matches.has('none') }
}

function iconOf(rule: ClassedIconRule | null, value: string | null): IconName | null | undefined {
	if (!rule) return undefined
	if (value === null) return null
	const found = rule.classes.find((entry) => entry.value === value)
	return knownIcon(found ? found.icon : rule.other)
}

function tail(presence: Presence, other: LegendEntry, none: LegendEntry): LegendEntry[] {
	return [...(presence.other ? [other] : []), ...(presence.none ? [none] : [])]
}

// Color by class, with the icon of the same value when the icon follows the same
// attribute: one list, not two.
function colorClassBlock(
	context: Context,
	rule: ClassedColor,
	icon: ClassedIconRule | null,
): LegendBlock {
	const presence = classPresence(context, 'color', rule)
	if (icon) {
		const iconPresence = classPresence(context, 'icon', icon)
		presence.other ||= iconPresence.other
		presence.none ||= iconPresence.none
	}
	const listed = new Set(rule.classes.map((entry) => entry.value))
	const iconOnly = (icon?.classes ?? []).filter((entry) => !listed.has(entry.value))
	const entries: LegendEntry[] = [
		...rule.classes.map((entry) => ({
			label: { kind: 'value', value: entry.value } as const,
			color: entry.color,
			icon: iconOf(icon, entry.value),
		})),
		...iconOnly.map((entry) => ({
			label: { kind: 'value', value: entry.value } as const,
			color: rule.other,
			icon: knownIcon(entry.icon),
		})),
		...tail(
			presence,
			// No class value is empty: '' reads the icon rule's « Autres ».
			{ label: { kind: 'other' }, color: rule.other, icon: iconOf(icon, '') },
			{ label: { kind: 'none' }, color: context.color, icon: iconOf(icon, null) },
		),
	]
	return { kind: 'list', attribute: rule.attribute, entries }
}

function opacityClassBlock(
	context: Context,
	rule: Extract<OpacityRule, { mode: 'classes' }>,
): LegendBlock {
	const presence = classPresence(context, 'opacity', rule)
	const { color } = context
	const entries: LegendEntry[] = [
		...rule.classes.map((entry) => ({
			label: { kind: 'value', value: entry.value } as const,
			color,
			opacity: entry.opacity,
		})),
		...tail(
			presence,
			{ label: { kind: 'other' }, color, opacity: rule.other },
			{ label: { kind: 'none' }, color, opacity: context.fillOpacity },
		),
	]
	return { kind: 'list', attribute: rule.attribute, entries }
}

function iconClassBlock(context: Context, rule: ClassedIconRule): LegendBlock {
	const presence = classPresence(context, 'icon', rule)
	const { color } = context
	const entries: LegendEntry[] = [
		...rule.classes.map((entry) => ({
			label: { kind: 'value', value: entry.value } as const,
			color,
			icon: knownIcon(entry.icon),
		})),
		...tail(
			presence,
			{ label: { kind: 'other' }, color, icon: knownIcon(rule.other) },
			{ label: { kind: 'none' }, color, icon: null },
		),
	]
	return { kind: 'list', attribute: rule.attribute, entries }
}

// The mark of a share (0 to 1) of a number rule: a ramp color, or the fixed
// color at an opacity.
function numberMark(context: Context, rule: NumberRule, share: number) {
	const output = numberOutput(rule, share)
	return typeof output === 'number'
		? { color: context.color, opacity: Math.round(output) }
		: { color: output }
}

function noneEntry(context: Context, key: 'color' | 'opacity', rule: NumberRule) {
	if (context.input.linkedAttributes) return null
	const missing = governed(context, key, rule).some(
		(feature) => numberShare(rule, feature.properties) === null,
	)
	if (!missing) return null
	const entry: LegendEntry = { label: { kind: 'none' }, color: context.color }
	if (key === 'opacity') entry.opacity = context.fillOpacity
	return entry
}

function numberBlock(context: Context, key: 'color' | 'opacity', rule: NumberRule): LegendBlock {
	const none = noneEntry(context, key, rule)
	if (rule.mode === 'gradient') {
		return {
			kind: 'gradient',
			attribute: rule.attribute,
			from: { label: { kind: 'value', value: '' }, ...numberMark(context, rule, 0) },
			to: { label: { kind: 'value', value: '' }, ...numberMark(context, rule, 1) },
			min: rule.min,
			max: rule.max,
			none,
		}
	}
	const steps = rule.breaks.length - 1
	const entries: LegendEntry[] = rule.breaks.slice(0, -1).map((from, index) => ({
		label: { kind: 'range', from, to: rule.breaks[index + 1] as number },
		...numberMark(context, rule, stepShare(index, steps)),
	}))
	return { kind: 'list', attribute: rule.attribute, entries: none ? [...entries, none] : entries }
}

// Three reference discs: the largest value, then a quarter and a sixteenth of it
// (half and a quarter of the large radius), rounded to read well.
function roundForReading(value: number): number {
	if (value >= 10) {
		const magnitude = 10 ** (Math.floor(Math.log10(value)) - 1)
		return Math.round(value / magnitude) * magnitude
	}
	return Math.round(value * 10) / 10
}

function sizeBlock(rule: AttributeSizeRule): LegendBlock | null {
	if (rule.max <= 0) return null
	const values = [rule.max / 16, rule.max / 4, rule.max].map(roundForReading)
	const discs = [...new Set(values)]
		.filter((value) => value > 0)
		.map((value) => ({ value, radius: pointRadius(rule, value) }))
	return { kind: 'sizes', attribute: rule.attribute, discs }
}

function colorBlock(context: Context, icon: ClassedIconRule | null): LegendBlock | null {
	const rule = ownRule(context, 'color')
	if (!rule || rule.mode === 'fixed') return null
	if (rule.mode === 'classes') {
		return colorClassBlock(context, rule, icon?.attribute === rule.attribute ? icon : null)
	}
	return numberBlock(context, 'color', rule)
}

function opacityBlock(context: Context): LegendBlock | null {
	const rule = ownRule(context, 'opacity')
	if (!rule || rule.mode === 'fixed') return null
	if (rule.mode === 'classes') return opacityClassBlock(context, rule)
	return numberBlock(context, 'opacity', rule)
}

function ownRule<K extends keyof LayerStyleRules>(context: Context, key: K) {
	const layer = context.input.layers.find((entry) => entry.id === context.input.layerId)
	return layer?.styleRules?.[key]
}

// Whether a Calque sets one of its legend's properties by an attribute itself.
export function setsStyleByAttribute(rules: LayerStyleRules | null): boolean {
	if (!rules) return false
	return [rules.color, rules.opacity, rules.size, rules.icon].some(
		(rule) => rule !== undefined && rule.mode !== 'fixed' && rule.mode !== 'none',
	)
}

// The legend of a Calque, block by block; empty when its style is all fixed or
// inherited.
export function layerLegend(input: LegendInput): LegendBlock[] {
	const fixed = resolveLayerStyle(input.layers, input.layerId)
	const context: Context = {
		input,
		color: fixed.color,
		fillOpacity: fixed.fillOpacity,
		subtree: collectLayerSubtreeIds(input.layers, input.layerId),
	}
	const iconRule = ownRule(context, 'icon')
	const icon = iconRule?.mode === 'classes' ? iconRule : null
	const color = colorBlock(context, icon)
	const merged = color?.kind === 'list' && icon?.attribute === ownClassedColorAttribute(context)
	const size = ownRule(context, 'size')
	return [
		color,
		icon && !merged ? iconClassBlock(context, icon) : null,
		opacityBlock(context),
		size?.mode === 'attribute' ? sizeBlock(size) : null,
	].filter((block): block is LegendBlock => block !== null)
}

function ownClassedColorAttribute(context: Context): string | null {
	const rule = ownRule(context, 'color')
	return rule?.mode === 'classes' ? rule.attribute : null
}
