import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import type { DispatchProgress } from '@/lib/dispatch-progress'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { compactColumnsFor, unreadCountByAsset } from './asset-row-compact-columns'
import type { AssetRow } from './dialogs'

type StatusRow = RouterOutputs['assetStatus']['list'][number]

// The unread count of each Moyen's fil and the compact columns the visible rows
// need. Same `message.threads` query as the rail's badge, which keeps it live.
export function useCompactColumns(
	operationId: string,
	assets: AssetRow[],
	filteredOut: ReadonlySet<string>,
	statuses: StatusRow[],
	dispatchByAsset: Map<string, DispatchProgress | null>,
) {
	const trpc = useTRPC()
	const { data: threads } = useQuery(
		trpc.message.threads.queryOptions({ operationId, unreadScope: 'ascending' }),
	)
	const unreadByAsset = useMemo(() => unreadCountByAsset(threads ?? []), [threads])
	const visible = assets
		.filter((asset) => !filteredOut.has(asset.id))
		.map((asset) => ({
			id: asset.id,
			statusCode: statuses.find((status) => status.id === asset.statusId)?.code,
		}))
	return { unreadByAsset, columns: compactColumnsFor(visible, dispatchByAsset, unreadByAsset) }
}
