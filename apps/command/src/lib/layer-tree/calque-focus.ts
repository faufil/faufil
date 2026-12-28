import { drawDestinationLayerId } from './draw-destination'
import { ancestorLayerIds } from './tree'
import type { WireLayer, WireLayerTree } from './types'

// The style typed in a Calque's settings, shown on this
// workstation's map before « Enregistrer ». Never sent anywhere.
export type LayerStylePreview = Pick<
	WireLayer,
	'id' | 'color' | 'strokeWidth' | 'fillOpacity' | 'styleRules'
>

export function applyStylePreview(
	tree: WireLayerTree,
	preview: LayerStylePreview | null,
): WireLayerTree {
	if (!preview) return tree
	return {
		...tree,
		layers: tree.layers.map((layer) =>
			layer.id === preview.id ? { ...layer, ...preview } : layer,
		),
	}
}

export interface CalqueFocusState {
	stylePreview: LayerStylePreview | null
	// A drawing tool is picked on the map.
	drawing: boolean
	drawLayerId: string | null
	selectedId: string | null
	editingShapeId: string | null
}

export function isCalqueFocusActive(
	state: Pick<CalqueFocusState, 'stylePreview' | 'drawing' | 'editingShapeId'>,
): boolean {
	return !!(state.stylePreview || state.drawing || state.editingShapeId)
}

function focusRootId(
	tree: WireLayerTree,
	state: CalqueFocusState,
	linked: Pick<ReadonlySet<string>, 'has'>,
): string | null {
	if (state.stylePreview) return state.stylePreview.id
	if (state.editingShapeId) {
		return tree.features.find((feature) => feature.id === state.editingShapeId)?.layerId ?? null
	}
	return drawDestinationLayerId(tree, state.drawLayerId, state.selectedId, linked)
}

// While a Calque is set, or an Objet drawn or reshaped, the rest of the map is
// dimmed: these are the Calques kept crisp (that one and its sub-Calques).
// `null` = no such session, nothing is dimmed; an empty set = drawing into a
// Calque that does not exist yet.
export function calqueFocusLayerIds(
	tree: WireLayerTree,
	state: CalqueFocusState,
	linked: Pick<ReadonlySet<string>, 'has'>,
): ReadonlySet<string> | null {
	if (!isCalqueFocusActive(state)) return null
	const rootId = focusRootId(tree, state, linked)
	if (!rootId) return new Set()
	return new Set(
		tree.layers
			.filter((layer) => layer.id === rootId || ancestorLayerIds(tree, layer.id).includes(rootId))
			.map((layer) => layer.id),
	)
}

// The Objets drawn under the veil, and those of the focused Calques drawn above it.
export function splitByFocus<T extends { properties: { id: string } }>(
	features: T[],
	tree: WireLayerTree,
	focusIds: ReadonlySet<string> | null,
): { rest: T[]; focused: T[] } {
	if (!focusIds || focusIds.size === 0) return { rest: features, focused: [] }
	const layerOf = new Map(tree.features.map((feature) => [feature.id, feature.layerId]))
	const rest: T[] = []
	const focused: T[] = []
	for (const feature of features) {
		const layerId = layerOf.get(feature.properties.id)
		;(layerId && focusIds.has(layerId) ? focused : rest).push(feature)
	}
	return { rest, focused }
}
