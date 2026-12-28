import { z } from 'zod'

import { colorRuleSchema, opacityRuleSchema } from './layer-class-rules'
import { iconRuleSchema } from './layer-point-icon'
import { sizeRuleSchema } from './layer-point-size'

// Style by attribute. A Calque sets each style property
// separately in `layers.style_rules`, one key per property (`label` here, then
// `color`, `opacity`, `size`, `icon`). A missing key is inherited from the parent
// Calque; an explicit value, « Aucune » included, stops the inheritance.

// « Étiquette » : none, the Objet's own name, or the value of one attribute.
export const labelRuleSchema = z.discriminatedUnion('mode', [
	z.object({ mode: z.literal('none') }),
	z.object({ mode: z.literal('name') }),
	z.object({ mode: z.literal('attribute'), attribute: z.string().min(1).max(100) }),
])
export type LabelRule = z.infer<typeof labelRuleSchema>

export const layerStyleRulesSchema = z.object({
	label: labelRuleSchema.optional(),
	color: colorRuleSchema.optional(),
	opacity: opacityRuleSchema.optional(),
	size: sizeRuleSchema.optional(),
	icon: iconRuleSchema.optional(),
})
export type LayerStyleRules = z.infer<typeof layerStyleRulesSchema>
export type StyleRuleKey = keyof LayerStyleRules
type ResolvedStyleRules = Required<LayerStyleRules>

// The fixed value a property takes when nothing in the tree sets it.
export const FIXED_STYLE_RULES: ResolvedStyleRules = {
	label: { mode: 'none' },
	color: { mode: 'fixed' },
	opacity: { mode: 'fixed' },
	size: { mode: 'fixed' },
	icon: { mode: 'none' },
}

interface RuledLayerNode {
	id: string
	parentLayerId: string | null
	styleRules: LayerStyleRules | null
}

// The rule an Objet of `layerId` follows for `key`: the Objet's own override
// (when given), then its Calque's rule, then the nearest ancestor's, then the
// fixed value. Shared by the App PC and the public link.
export function resolveStyleRule<K extends StyleRuleKey>(
	layers: RuledLayerNode[],
	layerId: string,
	key: K,
	featureOverride?: LayerStyleRules | null,
): ResolvedStyleRules[K] {
	const own = featureOverride?.[key]
	if (own !== undefined) return own as ResolvedStyleRules[K]
	const byId = new Map(layers.map((layer) => [layer.id, layer]))
	const seen = new Set<string>()
	let cursor = byId.get(layerId)
	while (cursor && !seen.has(cursor.id)) {
		seen.add(cursor.id)
		const rule = cursor.styleRules?.[key]
		if (rule !== undefined) return rule as ResolvedStyleRules[K]
		cursor = cursor.parentLayerId ? byId.get(cursor.parentLayerId) : undefined
	}
	return FIXED_STYLE_RULES[key]
}

// The text an Objet shows under the label rule; null = no label (rule « Aucune »,
// or the Objet has no value for that attribute).
export function featureLabel(
	rule: LabelRule,
	feature: { name: string; properties: Record<string, string> },
): string | null {
	const raw =
		rule.mode === 'name'
			? feature.name
			: rule.mode === 'attribute'
				? feature.properties[rule.attribute]
				: undefined
	const text = raw?.trim()
	return text ? text : null
}
