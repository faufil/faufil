import type { ImageCorners } from '@faufil/domain'

import type { WireLayerTree } from './types'
import { type LayerVisibilityOverrides, isShownOnMap } from './visibility'

export interface MapReferenceImageRow {
	id: string
	corners: ImageCorners
	// Percent (10-100): this workstation's choice, else the Source's own default.
	opacity: number
}

// The Images calées the map draws: same rule as the tiles
// (the box and every ancestor's box checked), in tree order. The one being
// placed again is left out, the placement on the map draws it instead.
export function visibleReferenceImages(
	tree: WireLayerTree,
	overrides: LayerVisibilityOverrides,
	opacityById: Record<string, number>,
	placingId: string | null,
): MapReferenceImageRow[] {
	return tree.sources.flatMap((source) => {
		const corners = source.imageCorners
		if (source.kind !== 'image' || corners?.length !== 4 || source.id === placingId) return []
		if (!isShownOnMap(tree, overrides, source.id)) return []
		return [
			{
				id: source.id,
				corners: corners as ImageCorners,
				opacity: opacityById[source.id] ?? source.defaultOpacity,
			},
		]
	})
}
