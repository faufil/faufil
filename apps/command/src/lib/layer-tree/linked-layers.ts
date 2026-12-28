import { ancestorLayerIds } from './tree'
import type { WireLayerTree } from './types'
import { type LayerVisibilityOverrides, isShownHere } from './visibility'

// Which Calques liés the map draws on this workstation: the
// Calque and every Calque above it must be shown (same rule as the Objets, see
// `visibleLayerFeatures`), and its PMTiles file must be ready.
export function visibleLinkedLayerIds(
	tree: WireLayerTree,
	overrides: LayerVisibilityOverrides,
	readyLayerIds: readonly string[],
): string[] {
	const byId = new Map(tree.layers.map((layer) => [layer.id, layer]))
	return readyLayerIds.filter((id) => {
		const layer = byId.get(id)
		if (!layer || !isShownHere(overrides, id, layer.defaultVisible)) return false
		return ancestorLayerIds(tree, id).every((ancestorId) => {
			const ancestor = byId.get(ancestorId)
			return ancestor ? isShownHere(overrides, ancestorId, ancestor.defaultVisible) : true
		})
	})
}

// The attributes MapLibre hands back for a clicked tile feature, as the lines
// of the read-only bubble: scalar values only, nothing empty, in file order.
export function popupAttributes(properties: Record<string, unknown> | null | undefined): {
	name: string
	lines: [string, string][]
} {
	const lines: [string, string][] = []
	let name = ''
	for (const [key, value] of Object.entries(properties ?? {})) {
		if (value === null || value === undefined || value === '') continue
		const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
		if (
			!name &&
			['name', 'nom', 'title', 'titre', 'libelle', 'label'].includes(key.toLowerCase())
		) {
			name = text
			continue
		}
		lines.push([key, text])
	}
	return { name, lines }
}
