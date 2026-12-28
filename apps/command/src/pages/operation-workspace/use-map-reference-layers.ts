import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import {
	type MapReferenceLayerRow,
	visibleReferenceLayers,
} from '@/lib/layer-tree/reference-layers'
import type { LayerVisibilityOverrides } from '@/lib/layer-tree/visibility'
import { useTRPC } from '@/lib/trpc'

export type { MapReferenceLayerRow }

const NO_CHOICES = {}

// The raster Sources the map draws, from the same `layer.tree`
// and the same local choices as the Calques tab, so both sides always agree.
// Outside the workspace (no local choices) the shared defaults apply.
export function useMapReferenceLayers({
	operationId,
	overrides,
	opacityById,
}: {
	operationId: string
	overrides: LayerVisibilityOverrides | undefined
	opacityById: Record<string, number> | undefined
}) {
	const trpc = useTRPC()
	const { data: tree } = useQuery(trpc.layer.tree.queryOptions({ operationId }))

	const activeLayers = useMemo<MapReferenceLayerRow[]>(
		() =>
			tree ? visibleReferenceLayers(tree, overrides ?? NO_CHOICES, opacityById ?? NO_CHOICES) : [],
		[tree, overrides, opacityById],
	)

	return { activeLayers }
}
