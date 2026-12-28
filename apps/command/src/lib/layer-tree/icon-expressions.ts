import {
	ICON_POINT_RADIUS,
	type IconRule,
	MIN_ICON_RADIUS,
	type SizeRule,
	knownIcon,
} from '@faufil/domain'
import type { ExpressionSpecification } from 'maplibre-gl'

import { byClass } from './class-expressions'
import { pointIconImageId } from './point-icon-image'
import { FIXED_POINT_RADIUS, sizeExpression } from './point-size'

// The icon of a Calque lié's points, picked per object by
// MapLibre the way objectPointMarker picks it for Objets de calque: the image of
// the object's class, '' for none.

const imageOf = (name: string | null) => {
	const icon = knownIcon(name)
	return icon ? pointIconImageId(icon) : ''
}

export function iconExpression(rule: IconRule): ExpressionSpecification | string {
	if (rule.mode === 'none') return ''
	if (rule.mode === 'fixed') return imageOf(rule.icon)
	const entries = rule.classes.map((entry): [string, string] => [entry.value, imageOf(entry.icon)])
	return byClass(rule.attribute, entries, imageOf(rule.other), '')
}

export interface LinkedPointStyle {
	// The points' radius in px, a value or a per-object expression.
	radius: ExpressionSpecification | number
	// The icon image, null when no point of the Calque has one.
	icon: ExpressionSpecification | string | null
	// Which points show their icon: one, and a disc wide enough to read it.
	iconFilter: ExpressionSpecification
}

// A fixed-size point with an icon is a disc of ICON_POINT_RADIUS; a point sized
// by an attribute keeps its radius, and shows its icon only when wide enough.
export function linkedPointStyle(size: SizeRule, rule: IconRule): LinkedPointStyle {
	const icon = iconExpression(rule)
	const sized = sizeExpression(size)
	if (icon === '') return { radius: sized, icon: null, iconFilter: ['literal', false] }
	const hasIcon: ExpressionSpecification = ['!=', icon, '']
	const radius: ExpressionSpecification | number =
		size.mode === 'fixed'
			? typeof icon === 'string'
				? ICON_POINT_RADIUS
				: ['case', hasIcon, ICON_POINT_RADIUS, FIXED_POINT_RADIUS]
			: sized
	const wideEnough: ExpressionSpecification = ['>=', radius, MIN_ICON_RADIUS]
	return { radius, icon, iconFilter: ['all', hasIcon, wideEnough] }
}
