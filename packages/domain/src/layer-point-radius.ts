import { parseAttributeNumber } from './layer-attributes'
import { type SizeRule, pointRadius } from './layer-point-size'

// An Objet's point radius; null under « Fixe », where it stays a
// square. Apart from layer-point-size, which layer-style-rules reads.
export function objectPointRadius(
	rule: SizeRule,
	properties: Record<string, string>,
): number | null {
	if (rule.mode === 'fixed') return null
	return pointRadius(rule, parseAttributeNumber(properties[rule.attribute] ?? ''))
}
