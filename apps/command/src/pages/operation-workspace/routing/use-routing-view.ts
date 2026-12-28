import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useTRPC } from '@/lib/trpc'

import { routeColors } from './route-palette'
import { buildRoutingView } from './routing-view'

// Panel and map layer share these queries; use-operation-map-realtime-sync.ts refreshes them.
export function useRoutingView(
	operationId: string,
	assets: { id: string; name: string; paused?: boolean }[],
) {
	const trpc = useTRPC()
	const tours = useQuery(trpc.tour.list.queryOptions({ operationId }))
	const { data: headRoutes } = useQuery(trpc.poiAssignment.listRoutes.queryOptions({ operationId }))
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))

	const view = useMemo(
		() =>
			buildRoutingView({
				tours: tours.data ?? [],
				assets,
				pois: pois ?? [],
				headRoutes: headRoutes ?? [],
				now: Date.now(),
			}),
		[tours.data, assets, pois, headRoutes],
	)
	const colors = useMemo(() => routeColors(assets.map((asset) => asset.id)), [assets])

	return {
		...view,
		colors,
		isLoading: tours.isLoading,
		isError: tours.isError,
		refetch: tours.refetch,
	}
}
