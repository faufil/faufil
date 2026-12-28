import type { WireLayerTree } from './types'
import { type LayerVisibilityOverrides, isShownOnMap } from './visibility'

export interface MapReferenceLayerRow {
	id: string
	name: string
	sourceLabel: string
	urlTemplate: string
	attribution: string
	// Percent (10-100): this workstation's choice, else the Source's own default.
	opacity: number
}

// The raster tiles the map draws: the tiles Sources whose
// box and every ancestor's box are checked, in tree order. Nothing else decides
// it (the old per-device « calques actifs » list is gone).
export function visibleReferenceLayers(
	tree: WireLayerTree,
	overrides: LayerVisibilityOverrides,
	opacityById: Record<string, number>,
): MapReferenceLayerRow[] {
	return tree.sources
		.filter((source) => source.kind === 'tiles' && isShownOnMap(tree, overrides, source.id))
		.map((source) => ({
			id: source.id,
			name: source.name,
			sourceLabel: source.sourceLabel,
			urlTemplate: source.urlTemplate,
			attribution: source.attribution,
			opacity: opacityById[source.id] ?? source.defaultOpacity,
		}))
}
