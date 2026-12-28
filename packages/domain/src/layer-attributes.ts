import { collectLayerSubtreeIds } from './layer'

// The attributes a Calque can be styled by: those of its
// Objets and of its sub-Calques' Objets, or, for a Calque lié, those the
// PMTiles metadata lists. Each one is a text or a number, with its values or
// its range, which the next style properties (classes, steps) start from.

export interface LayerAttribute {
	key: string
	kind: 'text' | 'number'
	// Distinct values, most frequent first (text) or as the source lists them.
	values: string[]
	// Range of a number attribute; null for a text one.
	min: number | null
	max: number | null
	// More distinct values than `values` lists (GDAL caps the tilestats
	// list): classes can only be made of the values known.
	truncated: boolean
}

const MAX_VALUES = 100
const NUMBER_PATTERN = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)([eE][+-]?\d+)?$/

// Objet attributes are stored as text: « 12,4 » and « 12.4 » both read as 12.4.
// Anything else, an empty value included, is not a number.
export function parseAttributeNumber(value: string): number | null {
	const trimmed = value.trim()
	if (!NUMBER_PATTERN.test(trimmed)) return null
	const parsed = Number(trimmed.replace(',', '.'))
	return Number.isFinite(parsed) ? parsed : null
}

interface Accumulator {
	counts: Map<string, number>
	allNumbers: boolean
	min: number
	max: number
}

function addValue(entry: Accumulator, value: string) {
	if (value.trim() === '') return
	entry.counts.set(value, (entry.counts.get(value) ?? 0) + 1)
	const number = parseAttributeNumber(value)
	if (number === null) {
		entry.allNumbers = false
		return
	}
	entry.min = Math.min(entry.min, number)
	entry.max = Math.max(entry.max, number)
}

function toAttribute(key: string, entry: Accumulator): LayerAttribute {
	const isNumber = entry.allNumbers && entry.counts.size > 0
	const values = [...entry.counts.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, MAX_VALUES)
		.map(([value]) => value)
	return {
		key,
		kind: isNumber ? 'number' : 'text',
		values,
		min: isNumber ? entry.min : null,
		max: isNumber ? entry.max : null,
		truncated: entry.counts.size > MAX_VALUES,
	}
}

// An attribute is a number when every non-empty value of it is one.
export function collectLayerAttributes(
	layers: { id: string; parentLayerId: string | null }[],
	features: { layerId: string; properties: Record<string, string> }[],
	layerId: string,
): LayerAttribute[] {
	const subtree = collectLayerSubtreeIds(layers, layerId)
	const byKey = new Map<string, Accumulator>()
	for (const feature of features) {
		if (!subtree.has(feature.layerId)) continue
		for (const [key, value] of Object.entries(feature.properties)) {
			let entry = byKey.get(key)
			if (!entry) {
				entry = {
					counts: new Map(),
					allNumbers: true,
					min: Number.POSITIVE_INFINITY,
					max: Number.NEGATIVE_INFINITY,
				}
				byKey.set(key, entry)
			}
			addValue(entry, value)
		}
	}
	return [...byKey.entries()].map(([key, entry]) => toAttribute(key, entry))
}

interface TilestatsAttribute {
	attribute?: unknown
	type?: unknown
	values?: unknown
	count?: unknown
	min?: unknown
	max?: unknown
}

function tilestatsAttributes(metadata: unknown): TilestatsAttribute[] {
	const tilestats = (metadata as { tilestats?: { layers?: unknown } } | null)?.tilestats
	const layers = Array.isArray(tilestats?.layers) ? tilestats.layers : []
	return layers.flatMap((layer: { attributes?: unknown }) =>
		Array.isArray(layer?.attributes) ? (layer.attributes as TilestatsAttribute[]) : [],
	)
}

function fromTilestats(entry: TilestatsAttribute & { attribute: string }): LayerAttribute {
	const isNumber = entry.type === 'number'
	const values = (Array.isArray(entry.values) ? entry.values : [])
		.filter((value) => value !== null && value !== undefined)
		.map(String)
	return {
		key: entry.attribute,
		kind: isNumber ? 'number' : 'text',
		values: values.slice(0, MAX_VALUES),
		min: isNumber && typeof entry.min === 'number' ? entry.min : null,
		max: isNumber && typeof entry.max === 'number' ? entry.max : null,
		// `count` is the number of distinct values, `values` at most the first ones.
		truncated:
			values.length > MAX_VALUES ||
			(typeof entry.count === 'number' && entry.count > values.length),
	}
}

function bound(a: number | null, b: number | null, pick: (x: number, y: number) => number) {
	return a !== null && b !== null ? pick(a, b) : null
}

// The same attribute seen in two source layers: a number only if both say so.
function mergeAttributes(known: LayerAttribute, next: LayerAttribute): LayerAttribute {
	const bothNumbers = known.kind === 'number' && next.kind === 'number'
	return {
		key: known.key,
		kind: bothNumbers ? 'number' : 'text',
		values: [...new Set([...known.values, ...next.values])].slice(0, MAX_VALUES),
		min: bothNumbers ? bound(known.min, next.min, Math.min) : null,
		max: bothNumbers ? bound(known.max, next.max, Math.max) : null,
		truncated: known.truncated || next.truncated,
	}
}

// A Calque lié: the `tilestats` GDAL writes into the PMTiles metadata (type,
// values, min and max per attribute, per source layer), merged by attribute name.
export function attributesFromTilestats(metadata: unknown): LayerAttribute[] {
	const byKey = new Map<string, LayerAttribute>()
	for (const entry of tilestatsAttributes(metadata)) {
		if (typeof entry.attribute !== 'string' || entry.attribute === '') continue
		const next = fromTilestats({ ...entry, attribute: entry.attribute })
		const known = byKey.get(next.key)
		byKey.set(next.key, known ? mergeAttributes(known, next) : next)
	}
	return [...byKey.values()]
}
