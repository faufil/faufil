import type { LayerLink } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useTRPC } from '@/lib/trpc'

// No tRPC transformer: the domain's `Date`s arrive as ISO strings.
export type WireLayerLink = Omit<LayerLink, 'refreshedAt' | 'createdAt'> & {
	refreshedAt: string | null
	createdAt: string
}

const POLL_MS = 2000

// The Calques liés of the Operation, by Calque id. While a
// conversion runs the list is read again every couple of seconds; it stops once
// every link is ready or failed (the PMTiles file itself comes over HTTP Range).
export function useLayerLinks(operationId: string): ReadonlyMap<string, WireLayerLink> {
	const trpc = useTRPC()
	const { data } = useQuery({
		...trpc.layerLink.list.queryOptions({ operationId }),
		refetchInterval: (query) =>
			(query.state.data as WireLayerLink[] | undefined)?.some((link) => link.status === 'running')
				? POLL_MS
				: false,
	})
	return useMemo(
		() => new Map(((data ?? []) as unknown as WireLayerLink[]).map((link) => [link.layerId, link])),
		[data],
	)
}
