import { parseAttributeNumber } from './layer-attributes'
import type { ColorRamp } from './layer-class-rules'

// « Selon un attribut » for a number attribute: steps of
// equal count (five by default, so one extreme value does not make all the
// others look alike), or a continuous gradient between two bounds.

// From light to dark. Violet is the default; blue and red come last (§14).
export const COLOR_RAMPS: readonly { key: ColorRamp; light: string; dark: string }[] = [
	{ key: 'violet', light: '#e9e3f5', dark: '#3f2a70' },
	{ key: 'ocre', light: '#f6ead2', dark: '#6b3f07' },
	{ key: 'teal', light: '#d5efeb', dark: '#0b4f4a' },
	{ key: 'blue', light: '#dbe7fb', dark: '#1e3a8a' },
	{ key: 'red', light: '#fbe0e0', dark: '#7f1d1d' },
]
export const DEFAULT_COLOR_RAMP: ColorRamp = 'violet'
export const DEFAULT_STEP_COUNT = 5
export const MIN_STEP_COUNT = 2
export const MAX_STEP_COUNT = 9

function channels(hex: string): number[] {
	return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
}

// The color at `share` (0 = light, 1 = dark) of a ramp.
export function rampColor(ramp: ColorRamp, share: number): string {
	const found =
		COLOR_RAMPS.find((entry) => entry.key === ramp) ??
		(COLOR_RAMPS[0] as (typeof COLOR_RAMPS)[number])
	const light = channels(found.light)
	const dark = channels(found.dark)
	const t = Math.min(1, Math.max(0, share))
	const mixed = light.map((value, index) =>
		Math.round(value + ((dark[index] as number) - value) * t),
	)
	return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`
}

// Where step `index` of `count` sits on a ramp: the first is the lightest, the
// last the darkest; a single step is dark.
export function stepShare(index: number, count: number): number {
	return count <= 1 ? 1 : index / (count - 1)
}

// Where a value sits between two bounds; beyond them, the bound's own end.
export function gradientShare(min: number, max: number, value: number): number {
	if (value >= max) return 1
	if (value <= min) return 0
	return (value - min) / (max - min)
}

// What a share (0 to 1) gives: a ramp color, or a fill opacity in percent
// (unrounded) between the rule's two percentages.
export function numberOutput(
	rule: { ramp: ColorRamp } | { from: number; to: number },
	share: number,
): string | number {
	if ('ramp' in rule) return rampColor(rule.ramp, share)
	return rule.from + (rule.to - rule.from) * share
}

// Where an Objet's number value sits on a steps or gradient rule, 0 to 1; null
// when it has no number value (« Sans valeur », the fixed one).
export function numberShare(
	rule: { attribute: string } & ({ breaks: number[] } | { min: number; max: number }),
	properties: Record<string, string>,
): number | null {
	const value = parseAttributeNumber(properties[rule.attribute] ?? '')
	if (value === null) return null
	if ('breaks' in rule) return stepShare(stepIndex(rule.breaks, value), rule.breaks.length - 1)
	return gradientShare(rule.min, rule.max, value)
}

// `breaks` lists the lower bound of each step, then the upper bound of the
// last: a value belongs to the last step whose lower bound it reaches. Values
// below the first or above the last bound fall in the first or last step.
export function stepIndex(breaks: number[], value: number): number {
	const last = Math.max(0, breaks.length - 2)
	let index = 0
	for (let i = 1; i <= last; i += 1) if (value >= (breaks[i] as number)) index = i
	return index
}

export function countSteps(breaks: number[], values: number[]): number[] {
	const counts = Array.from({ length: Math.max(0, breaks.length - 1) }, () => 0)
	if (counts.length === 0) return counts
	for (const value of values) {
		const index = stepIndex(breaks, value)
		counts[index] = (counts[index] as number) + 1
	}
	return counts
}

// A bound changed by hand stays between its neighbours.
export function withBreak(breaks: number[], index: number, value: number): number[] {
	const low = breaks[index - 1] ?? Number.NEGATIVE_INFINITY
	const high = breaks[index + 1] ?? Number.POSITIVE_INFINITY
	return breaks.map((entry, i) => (i === index ? Math.min(high, Math.max(low, value)) : entry))
}

// Steps of equal count: bound i is the value found at the i-th `count`-th of the
// sorted values. Ties can merge two bounds, and fewer distinct values than
// steps give one step per value.
export function equalCountSteps(
	values: number[],
	count: number,
): { breaks: number[]; counts: number[] } {
	if (values.length === 0) return { breaks: [], counts: [] }
	const sorted = [...values].sort((a, b) => a - b)
	const n = sorted.length
	const min = sorted[0] as number
	const max = sorted[n - 1] as number
	const distinct = [...new Set(sorted)]
	const breaks =
		distinct.length <= count
			? [...distinct, max]
			: [
					min,
					...Array.from(
						{ length: count - 1 },
						(_, i) => sorted[Math.floor(((i + 1) * n) / count)] as number,
					),
					max,
				].filter(
					(value, i, all) => i === 0 || i === all.length - 1 || value > (all[i - 1] as number),
				)
	return { breaks, counts: countSteps(breaks, sorted) }
}

// The values of an attribute that read as numbers.
export function numberValues(
	objects: { properties: Record<string, string> }[],
	attribute: string,
): number[] {
	return objects.flatMap((object) => {
		const parsed = parseAttributeNumber(object.properties[attribute] ?? '')
		return parsed === null ? [] : [parsed]
	})
}

// For a Calque lié (more than 2 000 objects, kept as a PMTiles), the server
// computes the steps of every count at conversion and on « Actualiser », for
// each number attribute, and keeps them with the link.
export type NumberStepsSummary = Record<
	string,
	Record<string, { breaks: number[]; counts: number[] }>
>

// An attribute is a number one when every non-empty value of it reads as one
// (null marks an attribute that is not).
function collectNumbers(
	objects: { properties: Record<string, string> }[],
): Map<string, number[] | null> {
	const byKey = new Map<string, number[] | null>()
	for (const object of objects) {
		for (const [key, raw] of Object.entries(object.properties)) {
			const known = byKey.get(key)
			if (raw.trim() === '' || known === null) continue
			const parsed = parseAttributeNumber(raw)
			if (parsed === null) byKey.set(key, null)
			else if (known) known.push(parsed)
			else byKey.set(key, [parsed])
		}
	}
	return byKey
}

export function summarizeNumberSteps(
	objects: { properties: Record<string, string> }[],
): NumberStepsSummary {
	const summary: NumberStepsSummary = {}
	for (const [key, values] of collectNumbers(objects)) {
		if (!values) continue
		const sorted = values.sort((a, b) => a - b)
		const perCount: Record<string, { breaks: number[]; counts: number[] }> = {}
		for (let count = MIN_STEP_COUNT; count <= MAX_STEP_COUNT; count += 1) {
			perCount[String(count)] = equalCountSteps(sorted, count)
		}
		summary[key] = perCount
	}
	return summary
}
