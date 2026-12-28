import type { ColorRule, OpacityRule } from '@faufil/domain'
import type { ExpressionSpecification } from 'maplibre-gl'

import { numberExpression } from './number-expressions'

// A Calque lié's objects are only in its PMTiles, so their
// class is picked by MapLibre: the class value, else « Autres » when the object
// has a value, else the fixed one (« Sans valeur »). Same rule as matchClass.
export function byClass<T extends string | number>(
	attribute: string,
	entries: [value: string, output: T][],
	other: T,
	fixed: T,
): ExpressionSpecification {
	const value: ExpressionSpecification = ['to-string', ['coalesce', ['get', attribute], '']]
	const known: ExpressionSpecification | T =
		entries.length > 0
			? (['match', value, ...entries.flat(), other] as unknown as ExpressionSpecification)
			: other
	return ['case', ['==', value, ''], fixed, known] as ExpressionSpecification
}

export function colorExpression(rule: ColorRule, fixed: string): ExpressionSpecification | string {
	if (rule.mode === 'fixed') return fixed
	if (rule.mode !== 'classes') return numberExpression(rule, fixed)
	const entries = rule.classes.map((entry): [string, string] => [entry.value, entry.color])
	return byClass(rule.attribute, entries, rule.other, fixed)
}

// Fill opacity, 0 to 1 as MapLibre wants it.
export function opacityExpression(
	rule: OpacityRule,
	fixed: number,
): ExpressionSpecification | number {
	if (rule.mode === 'fixed') return fixed / 100
	if (rule.mode !== 'classes') return numberExpression(rule, fixed / 100)
	const entries = rule.classes.map((entry): [string, number] => [entry.value, entry.opacity / 100])
	return byClass(rule.attribute, entries, rule.other / 100, fixed / 100)
}
