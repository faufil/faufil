import type {
	WireLayer as Layer,
	WireLayerFeature as LayerFeature,
	WireLayerSource as LayerSource,
	WireLayerTree as LayerTree,
} from './types'

// The Calques tab's tree, built from the flat `layer.tree`
// payload. Pure: no React, no storage. Within one Calque the order is
// sub-Calques, then Objets, then Sources raster (each by `position`), the way
// the mockups (10, 11) stack them.

export type LayerRow =
	| {
			kind: 'layer'
			id: string
			depth: number
			layer: Layer
			// Objets and Sources in the whole subtree (the figure next to the eye).
			count: number
			expandable: boolean
			expanded: boolean
	  }
	| { kind: 'feature'; id: string; depth: number; feature: LayerFeature }
	| { kind: 'source'; id: string; depth: number; source: LayerSource }

export interface BuildRowsOptions {
	expandedIds: ReadonlySet<string>
	// Case- and accent-insensitive name filter; empty = no filter.
	query?: string
}

export function normalizeLayerSearch(value: string): string {
	return value
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.trim()
}

interface Index {
	childLayers: Map<string | null, Layer[]>
	featuresByLayer: Map<string, LayerFeature[]>
	sourcesByParent: Map<string | null, LayerSource[]>
}

function group<T>(items: T[], key: (item: T) => string | null): Map<string | null, T[]> {
	const map = new Map<string | null, T[]>()
	for (const item of items) {
		const k = key(item)
		const list = map.get(k) ?? []
		list.push(item)
		map.set(k, list)
	}
	return map
}

function indexTree(tree: LayerTree): Index {
	return {
		childLayers: group(tree.layers, (layer) => layer.parentLayerId),
		featuresByLayer: group(tree.features, (feature) => feature.layerId) as Map<
			string,
			LayerFeature[]
		>,
		sourcesByParent: group(tree.sources, (source) => source.layerId),
	}
}

function subtreeCount(index: Index, layerId: string): number {
	let total =
		(index.featuresByLayer.get(layerId)?.length ?? 0) +
		(index.sourcesByParent.get(layerId)?.length ?? 0)
	for (const child of index.childLayers.get(layerId) ?? []) total += subtreeCount(index, child.id)
	return total
}

// Ids of every Calque holding something that matches `query` (itself included),
// so a search opens the path down to each hit.
function matchingLayerIds(index: Index, query: string): Set<string> {
	const matches = new Set<string>()
	const anyNamed = (items: { name: string }[]) =>
		items.some((item) => normalizeLayerSearch(item.name).includes(query))
	const visit = (layer: Layer): boolean => {
		const holdsMatch =
			normalizeLayerSearch(layer.name).includes(query) ||
			anyNamed(index.featuresByLayer.get(layer.id) ?? []) ||
			anyNamed(index.sourcesByParent.get(layer.id) ?? [])
		// Every child is visited (no short-circuit): each one records its own match.
		const childHit = (index.childLayers.get(layer.id) ?? []).map(visit).some(Boolean)
		const hit = holdsMatch || childHit
		if (hit) matches.add(layer.id)
		return hit
	}
	for (const root of index.childLayers.get(null) ?? []) visit(root)
	return matches
}

function leafRows(features: LayerFeature[], sources: LayerSource[], depth: number): LayerRow[] {
	return [
		...features.map((feature): LayerRow => ({ kind: 'feature', id: feature.id, depth, feature })),
		...sources.map((source): LayerRow => ({ kind: 'source', id: source.id, depth, source })),
	]
}

export function buildLayerRows(tree: LayerTree, options: BuildRowsOptions): LayerRow[] {
	const index = indexTree(tree)
	const query = normalizeLayerSearch(options.query ?? '')
	const filtering = query.length > 0
	const matching = filtering ? matchingLayerIds(index, query) : null
	const rows: LayerRow[] = []

	const keep = (name: string) => !filtering || normalizeLayerSearch(name).includes(query)

	const contentOf = (layer: Layer) => {
		// A Calque that matches by its own name shows everything it holds.
		const ownMatch = filtering && normalizeLayerSearch(layer.name).includes(query)
		const kept = (name: string) => ownMatch || keep(name)
		return {
			features: (index.featuresByLayer.get(layer.id) ?? []).filter((f) => kept(f.name)),
			sources: (index.sourcesByParent.get(layer.id) ?? []).filter((s) => kept(s.name)),
			subLayers: (index.childLayers.get(layer.id) ?? []).filter(
				(child) => !matching || matching.has(child.id),
			),
		}
	}

	const walk = (parentId: string | null, depth: number) => {
		for (const layer of index.childLayers.get(parentId) ?? []) {
			if (matching && !matching.has(layer.id)) continue
			const { features, sources, subLayers } = contentOf(layer)
			const expandable = features.length + sources.length + subLayers.length > 0
			const expanded = expandable && (filtering || options.expandedIds.has(layer.id))
			rows.push({
				kind: 'layer',
				id: layer.id,
				depth,
				layer,
				count: subtreeCount(index, layer.id),
				expandable,
				expanded,
			})
			if (!expanded) continue
			walk(layer.id, depth + 1)
			rows.push(...leafRows(features, sources, depth + 1))
		}
	}
	walk(null, 0)

	const looseSources = (index.sourcesByParent.get(null) ?? []).filter((s) => keep(s.name))
	rows.push(...leafRows([], looseSources, 0))
	return rows
}

// Ancestors of a Calque or an Objet, nearest last, to open the path down to it
// when the map is clicked.
export function ancestorLayerIds(tree: LayerTree, id: string): string[] {
	const byId = new Map(tree.layers.map((layer) => [layer.id, layer]))
	const feature = tree.features.find((f) => f.id === id)
	const source = tree.sources.find((s) => s.id === id)
	let cursor: string | null = feature
		? feature.layerId
		: source
			? source.layerId
			: (byId.get(id)?.parentLayerId ?? null)
	const path: string[] = []
	const seen = new Set<string>()
	while (cursor && !seen.has(cursor)) {
		seen.add(cursor)
		path.unshift(cursor)
		cursor = byId.get(cursor)?.parentLayerId ?? null
	}
	return path
}
