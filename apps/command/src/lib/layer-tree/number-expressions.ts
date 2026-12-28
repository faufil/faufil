import { numberOutput, stepShare } from '@faufil/domain'
import type { ExpressionSpecification } from 'maplibre-gl'

import type { NumberRule } from './number-rules'

// A Calque lié's steps and gradients, picked per object by
// MapLibre the way resolveObjectStyle picks them for Objets de calque: an object
// without a number value takes the fixed value (« Sans valeur »).

type Output = string | number

// MapLibre wants the opacity from 0 to 1.
function outputAt(rule: NumberRule, share: number): Output {
	const output = numberOutput(rule, share)
	return typeof output === 'number' ? output / 100 : output
}

function byNumber(rule: NumberRule): ExpressionSpecification | Output {
	const input: ExpressionSpecification = ['to-number', ['get', rule.attribute]]
	if (rule.mode === 'gradient') {
		if (!(rule.max > rule.min)) return outputAt(rule, 1)
		return [
			'interpolate',
			['linear'],
			input,
			rule.min,
			outputAt(rule, 0),
			rule.max,
			outputAt(rule, 1),
		]
	}
	const count = rule.breaks.length - 1
	// MapLibre wants strictly rising stops: of two equal bounds, the later step wins,
	// as in stepIndex.
	const stops: [number, Output][] = []
	for (let index = 1; index < count; index += 1) {
		const stop: [number, Output] = [
			rule.breaks[index] as number,
			outputAt(rule, stepShare(index, count)),
		]
		if (stops.length > 0 && (stops.at(-1) as [number, Output])[0] >= stop[0]) stops.pop()
		stops.push(stop)
	}
	const first = outputAt(rule, stepShare(0, count))
	if (stops.length === 0) return first
	return ['step', input, first, ...stops.flat()] as unknown as ExpressionSpecification
}

// `fixed` is a color, or an opacity from 0 to 1.
export function numberExpression(rule: NumberRule, fixed: Output): ExpressionSpecification {
	const hasNumber: ExpressionSpecification = ['==', ['typeof', ['get', rule.attribute]], 'number']
	return ['case', hasNumber, byNumber(rule), fixed] as ExpressionSpecification
}
