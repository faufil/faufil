import {
	type ColorRule,
	type OpacityRule,
	buildColorClasses,
	buildOpacityClasses,
} from '@faufil/domain'

import { LAYER_PALETTE, OTHER_CLASS_COLOR } from './palette'

const PALETTE = LAYER_PALETTE.map((swatch) => swatch.value)

type ClassedColor = Extract<ColorRule, { mode: 'classes' }>
type ClassedOpacity = Extract<OpacityRule, { mode: 'classes' }>

// The classes already set for this same attribute, which « Recalculer » keeps.
function sameAttribute<R extends { mode: string; attribute?: string }>(
	previous: R | undefined,
	attribute: string,
) {
	return previous?.mode === 'classes' && previous.attribute === attribute ? previous : undefined
}

// « Selon un attribut » for the color: one class per frequent value,
// colors from the Calques' palette (never red or blue), « Autres » in grey.
export function colorClassRule(
	attribute: string,
	values: string[],
	previous: ColorRule | undefined,
): ClassedColor {
	const known = sameAttribute(previous, attribute) as ClassedColor | undefined
	return {
		mode: 'classes',
		attribute,
		classes: buildColorClasses(values, known?.classes ?? [], PALETTE),
		other: known?.other ?? OTHER_CLASS_COLOR,
	}
}

// Same for the opacity: a new class starts at the Calque's fixed opacity.
export function opacityClassRule(
	attribute: string,
	values: string[],
	previous: OpacityRule | undefined,
	fixedOpacity: number,
): ClassedOpacity {
	const known = sameAttribute(previous, attribute) as ClassedOpacity | undefined
	return {
		mode: 'classes',
		attribute,
		classes: buildOpacityClasses(values, known?.classes ?? [], fixedOpacity),
		other: known?.other ?? fixedOpacity,
	}
}
