import type { WireLayerTree } from './types'

// The Calque a new Objet is drawn into: the one picked with « Changer »
// if any, else the Calque selected in the tree (or the one holding the selected
// Objet or Source). `null` means « nothing selected »: the first stroke then
// creates a « Sans titre » Calque at the root. A Calque lié is read-only and is
// never a destination.
export function drawDestinationLayerId(
	tree: WireLayerTree,
	chosenLayerId: string | null,
	selectedId: string | null,
	linkedLayerIds: Pick<ReadonlySet<string>, 'has'>,
): string | null {
	const drawable = (layerId: string | null) =>
		layerId && !linkedLayerIds.has(layerId) ? layerId : null
	if (chosenLayerId && tree.layers.some((layer) => layer.id === chosenLayerId)) {
		const chosen = drawable(chosenLayerId)
		if (chosen) return chosen
	}
	if (!selectedId) return null
	if (tree.layers.some((layer) => layer.id === selectedId)) return drawable(selectedId)
	const feature = tree.features.find((candidate) => candidate.id === selectedId)
	if (feature) return drawable(feature.layerId)
	return drawable(tree.sources.find((candidate) => candidate.id === selectedId)?.layerId ?? null)
}

// « Secteurs / Accès », for the banner and the Objet's breadcrumb.
export function layerPathLabel(tree: WireLayerTree, layerId: string, separator = ' › '): string {
	const names: string[] = []
	const seen = new Set<string>()
	let cursor: string | null = layerId
	while (cursor && !seen.has(cursor)) {
		seen.add(cursor)
		const layer = tree.layers.find((candidate) => candidate.id === cursor)
		if (!layer) break
		names.unshift(layer.name)
		cursor = layer.parentLayerId
	}
	return names.join(separator)
}
