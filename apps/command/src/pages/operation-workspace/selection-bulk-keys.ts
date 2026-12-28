import type { QueryKey } from '@tanstack/react-query'

import type { useTRPC } from '@/lib/trpc'

import type { BulkAction } from './selection-bulk'

// What a grouped action makes stale once every Moyen has run.
export function invalidatedBy(
	trpc: ReturnType<typeof useTRPC>,
	input: { operationId: string },
	action: BulkAction,
): QueryKey[] {
	if (action === 'message') return [trpc.message.pathKey()]
	if (action === 'recall')
		return [
			trpc.poiAssignment.listActive.queryKey(input),
			trpc.poiAssignment.listRoutes.queryKey(input),
		]
	return [trpc.asset.list.queryKey(input), trpc.tour.list.queryKey(input)]
}
