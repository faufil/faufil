import { z } from 'zod'

import { MAX_ATTRIBUTE_CLASSES } from './layer-class-rules'

// Only zod and layer-class-rules here: layer-style-rules reads this file.
// The « Icône » of a Calque's points. « Aucune » (the
// default), « Fixe » (one icon for every point), or one icon per class of a
// text attribute, the same eight classes as the color, then « Autres ». No
// class gets an icon by default. An icon is stored by name, not checked
// against ICON_NAMES: an icon removed from the catalog still parses, and the
// point is drawn without it.

// A point with an icon and a fixed size is a disc of this radius, wide enough
// to read the icon. A point sized by an attribute keeps its radius; under the
// minimum, its icon is hidden and the disc stays.
export const ICON_POINT_RADIUS = 11
export const MIN_ICON_RADIUS = 8

const iconKeySchema = z.string().min(1).max(64)

export const iconRuleSchema = z.discriminatedUnion('mode', [
	z.object({ mode: z.literal('none') }),
	z.object({ mode: z.literal('fixed'), icon: iconKeySchema }),
	z.object({
		mode: z.literal('classes'),
		attribute: z.string().min(1).max(100),
		classes: z
			.array(z.object({ value: z.string().min(1).max(500), icon: iconKeySchema.nullable() }))
			.max(MAX_ATTRIBUTE_CLASSES),
		other: iconKeySchema.nullable(),
	}),
])
export type IconRule = z.infer<typeof iconRuleSchema>
export type ClassedIconRule = Extract<IconRule, { mode: 'classes' }>

// The classes of a text attribute (`values` comes most frequent first).
// « Recalculer » passes the classes in place: a value already known keeps its
// icon, a new one has none.
export function buildIconClasses(
	values: string[],
	known: { value: string; icon: string | null }[],
): { value: string; icon: string | null }[] {
	const knownIcon = new Map(known.map((entry) => [entry.value, entry.icon]))
	return values
		.filter((value) => value.trim() !== '')
		.slice(0, MAX_ATTRIBUTE_CLASSES)
		.map((value) => ({ value, icon: knownIcon.get(value) ?? null }))
}

// « Selon un attribut » for `attribute`, keeping the classes and « Autres » of
// `previous` when it already classed that same attribute.
export function iconClassRule(
	attribute: string,
	values: string[],
	previous: IconRule | undefined,
): ClassedIconRule {
	const known =
		previous?.mode === 'classes' && previous.attribute === attribute ? previous : undefined
	return {
		mode: 'classes',
		attribute,
		classes: buildIconClasses(values, known?.classes ?? []),
		other: known?.other ?? null,
	}
}
