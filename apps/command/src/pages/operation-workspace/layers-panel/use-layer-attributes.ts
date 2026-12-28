import {
	type LayerAttribute,
	attributesFromTilestats,
	collectLayerAttributes,
} from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { linkedFileUrl, readLinkedMetadata } from '@/lib/layer-tree/pmtiles-archive'
import type { WireLayerTree } from '@/lib/layer-tree/types'

import type { WireLayerLink } from './linked/use-layer-links'

// The PMTiles metadata of a ready Calque lié, read once (also its geometries).
export function useLinkedMetadata(link: WireLayerLink | undefined): unknown {
	const url = link?.status === 'ready' ? linkedFileUrl(link) : null
	return useQuery({
		queryKey: ['layer-link-metadata', url],
		queryFn: () => readLinkedMetadata(url as string),
		enabled: url !== null,
		staleTime: Number.POSITIVE_INFINITY,
	}).data
}

// The attributes a Calque can be styled by: its Objets'
// and its sub-Calques', or for a Calque lié the PMTiles metadata (`tilestats`).
export function useLayerAttributes(
	tree: WireLayerTree,
	layerId: string,
	link: WireLayerLink | undefined,
): LayerAttribute[] {
	const metadata = useLinkedMetadata(link)
	return useMemo(
		() =>
			link
				? metadata === undefined
					? []
					: attributesFromTilestats(metadata)
				: collectLayerAttributes(tree.layers, tree.features, layerId),
		[link, metadata, tree, layerId],
	)
}
