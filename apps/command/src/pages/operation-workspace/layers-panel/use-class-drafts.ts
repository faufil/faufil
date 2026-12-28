import {
	type ColorRule,
	type LayerAttribute,
	type LayerStyleRules,
	type OpacityRule,
	resolveClassRule,
} from '@faufil/domain'
import { useMemo, useState } from 'react'

import { countClasses } from '@/lib/layer-tree/class-counts'
import { colorClassRule, opacityClassRule } from '@/lib/layer-tree/class-rules'
import { linkNumberSource, numberRule, objectsNumberSource } from '@/lib/layer-tree/number-rules'
import type { WireLayer, WireLayerTree } from '@/lib/layer-tree/types'

import type { LayerClassSetting } from './layer-class-setting'
import type { WireLayerLink } from './linked/use-layer-links'

type SettingProps = Omit<Parameters<typeof LayerClassSetting>[0], 'children'>

interface FixedDraft<T> {
	// The Calque's own fixed value (null = inherited) and the one shown.
	own: T | null
	shown: T
	set: (value: T) => void
}

// The rules of the Calque with color and opacity replaced; undefined = inherited.
export function withClassRules(
	current: LayerStyleRules | null,
	rules: { color: ColorRule | undefined; opacity: OpacityRule | undefined },
): LayerStyleRules | null {
	const { color: _color, opacity: _opacity, ...others } = current ?? {}
	const next: LayerStyleRules = {
		...others,
		...(rules.color ? { color: rules.color } : {}),
		...(rules.opacity ? { opacity: rules.opacity } : {}),
	}
	return Object.keys(next).length > 0 ? next : null
}

// « Couleur » and « Opacité » being edited in a Calque's settings.
export function useClassDrafts(args: {
	layer: WireLayer
	tree: WireLayerTree
	link?: WireLayerLink
	attributes: LayerAttribute[]
	color: FixedDraft<string>
	opacity: FixedDraft<number>
}) {
	const { layer, tree, link, attributes, color, opacity } = args
	const linked = !!link
	const [colorRule, setColorRule] = useState(layer.styleRules?.color)
	const [opacityRule, setOpacityRule] = useState(layer.styleRules?.opacity)
	const parentId = layer.parentLayerId
	const attributeOf = (key: string) => attributes.find((entry) => entry.key === key)
	const valuesOf = (key: string) => attributeOf(key)?.values ?? []
	// Steps of a number attribute: the Objets' values, or the server's for a link.
	const numbers = useMemo(
		() =>
			link ? linkNumberSource(link.numberSteps, attributes) : objectsNumberSource(tree, layer.id),
		[link, attributes, tree, layer.id],
	)
	const byNumber = (property: 'color' | 'opacity', key: string, previous: unknown) =>
		attributeOf(key)?.kind === 'number'
			? numberRule(property, key, numbers, previous as ColorRule | OpacityRule)
			: undefined
	// Nothing set here: the Calque's own fixed value, else what the parent follows.
	const shown = <K extends 'color' | 'opacity'>(key: K, ownFixed: boolean) =>
		ownFixed || !parentId
			? ({ mode: 'fixed' } as const)
			: resolveClassRule(tree.layers, parentId, key)
	// « Fixe » at the root is the same as nothing set.
	const keep = <R extends { mode: string }>(rule: R | undefined) =>
		rule?.mode === 'fixed' && !parentId ? undefined : rule
	const common = {
		canInherit: !!parentId,
		attributes,
		numbers,
		counts: linked
			? () => null
			: (rule: Parameters<typeof countClasses>[2]) => countClasses(tree, layer.id, rule),
	}

	const colorProps: SettingProps = {
		...common,
		property: 'color',
		rule: colorRule ?? shown('color', color.own !== null),
		explicit: colorRule !== undefined,
		fixed: color.shown,
		onChange: (rule) => setColorRule(keep(rule as ColorRule | undefined)),
		onFixedChange: (value) => color.set(String(value)),
		build: (attribute, previous) =>
			byNumber('color', attribute, previous) ??
			colorClassRule(attribute, valuesOf(attribute), previous as ColorRule),
		rebuild: (attribute, previous, options) =>
			numberRule('color', attribute, numbers, previous, options),
	}
	const opacityProps: SettingProps = {
		...common,
		property: 'opacity',
		rule: opacityRule ?? shown('opacity', opacity.own !== null),
		explicit: opacityRule !== undefined,
		fixed: opacity.shown,
		onChange: (rule) => setOpacityRule(keep(rule as OpacityRule | undefined)),
		onFixedChange: (value) => opacity.set(Number(value)),
		build: (attribute, previous) =>
			byNumber('opacity', attribute, previous) ??
			opacityClassRule(attribute, valuesOf(attribute), previous as OpacityRule, opacity.shown),
		rebuild: (attribute, previous, options) =>
			numberRule('opacity', attribute, numbers, previous, options),
	}
	return {
		color: colorProps,
		opacity: opacityProps,
		apply: (current: LayerStyleRules | null) =>
			withClassRules(current, { color: colorRule, opacity: opacityRule }),
	}
}
