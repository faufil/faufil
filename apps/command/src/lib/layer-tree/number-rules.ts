import {
	type ColorRule,
	DEFAULT_COLOR_RAMP,
	DEFAULT_STEP_COUNT,
	type LayerAttribute,
	type NumberStepsSummary,
	type OpacityRule,
	collectLayerSubtreeIds,
	countSteps,
	equalCountSteps,
	numberValues,
} from '@faufil/domain'

import type { WireLayerTree } from './types'

// « Selon un attribut » with a number attribute: steps of
// equal count (the default) or a continuous gradient.

export type NumberRule = Extract<ColorRule | OpacityRule, { mode: 'steps' | 'gradient' }>
export type NumberMode = NumberRule['mode']

// Where the steps of an attribute come from: the Calque's Objets, or for a
// Calque lié the steps the server computed and the range its PMTiles lists.
export interface NumberSource {
	// null when the source cannot give steps (an older link, converted before steps existed).
	steps: (attribute: string, count: number) => { breaks: number[]; counts: number[] } | null
	range: (attribute: string) => { min: number; max: number } | null
	// Objets per step for these bounds; null when unknown (a Calque lié's moved bounds).
	counts: (attribute: string, breaks: number[]) => number[] | null
	// Objets without a value; null when unknown.
	none: (attribute: string) => number | null
}

export function objectsNumberSource(tree: WireLayerTree, layerId: string): NumberSource {
	const subtree = collectLayerSubtreeIds(tree.layers, layerId)
	const objects = tree.features.filter((feature) => subtree.has(feature.layerId))
	const cache = new Map<string, number[]>()
	const values = (attribute: string) => {
		const known = cache.get(attribute) ?? numberValues(objects, attribute)
		cache.set(attribute, known)
		return known
	}
	return {
		steps: (attribute, count) => equalCountSteps(values(attribute), count),
		range: (attribute) => {
			const all = values(attribute)
			return all.length > 0 ? { min: Math.min(...all), max: Math.max(...all) } : null
		},
		counts: (attribute, breaks) => countSteps(breaks, values(attribute)),
		none: (attribute) => objects.length - values(attribute).length,
	}
}

export function linkNumberSource(
	summary: NumberStepsSummary | null,
	attributes: LayerAttribute[],
): NumberSource {
	const stored = (attribute: string, count: number) => summary?.[attribute]?.[String(count)] ?? null
	return {
		steps: (attribute, count) => (summary ? stored(attribute, count) : null),
		range: (attribute) => {
			const found = attributes.find((entry) => entry.key === attribute)
			return found?.min != null && found.max != null ? { min: found.min, max: found.max } : null
		},
		// Counts are only known for bounds the server computed, whichever count gave them.
		counts: (attribute, breaks) => {
			const same = (known: number[]) =>
				known.length === breaks.length && known.every((value, i) => value === breaks[i])
			const found = Object.values(summary?.[attribute] ?? {}).find((entry) => same(entry.breaks))
			return found?.counts ?? null
		},
		none: () => null,
	}
}

const DEFAULT_OPACITY = { from: 20, to: 90 }

function looksOf(property: 'color' | 'opacity', previous: ColorRule | OpacityRule | undefined) {
	if (property === 'color') {
		const ramp = previous && 'ramp' in previous ? previous.ramp : DEFAULT_COLOR_RAMP
		return { ramp }
	}
	return previous && 'from' in previous
		? { from: previous.from, to: previous.to }
		: { ...DEFAULT_OPACITY }
}

// The rule for a number attribute, keeping the ramp (or the two percentages) of
// `previous`. Steps unless asked otherwise or the source has none; « Recalculer »
// is this same call with the rule's own mode and number of steps.
export function numberRule(
	property: 'color' | 'opacity',
	attribute: string,
	source: NumberSource,
	previous: ColorRule | OpacityRule | undefined,
	options: { mode?: NumberMode; count?: number } = {},
): NumberRule | null {
	const sameMode = previous?.mode === 'steps' || previous?.mode === 'gradient'
	const mode = options.mode ?? (sameMode ? previous.mode : 'steps')
	// The count asked for is kept: equal values can leave fewer steps, and
	// « Recalculer » must not shrink them further.
	const count = options.count ?? (previous?.mode === 'steps' ? previous.count : DEFAULT_STEP_COUNT)
	const steps = source.steps(attribute, count)
	const base = { attribute, ...looksOf(property, previous) }
	if (mode === 'steps' && steps && steps.breaks.length >= 2) {
		return { ...base, mode: 'steps', breaks: steps.breaks, count } as NumberRule
	}
	const range = source.range(attribute)
	if (!range) return null
	return { ...base, mode: 'gradient', min: range.min, max: range.max } as NumberRule
}
