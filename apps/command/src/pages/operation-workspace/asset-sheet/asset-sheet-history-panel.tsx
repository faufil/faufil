import type { AssetSheetStatus } from '@faufil/domain'
import { useCallback, useEffect, useMemo } from 'react'

import { useNow } from '@/hooks/use-now'

import type { AssetRowItemProps } from '../asset-row-item'
import { useOperationWorkspace } from '../workspace-context'
import { AssetSheetHistory } from './asset-sheet-history'
import { useAssetHistory } from './asset-sheet-history-data'

const NO_STATUS_COLOR = '#9ca3af'

// The « Historique » panel, with its reads: mounted only while the tab is shown,
// so an Observateur, who has no such tab, never calls `listEvents`.
export function AssetSheetHistoryPanel({ rowProps }: { rowProps: AssetRowItemProps }) {
	const ws = useOperationWorkspace()
	const nowMs = useNow(30_000)
	const now = useMemo(() => new Date(nowMs), [nowMs])
	const { operation, operationId } = ws
	const closedAt = operation?.status === 'CLOSED' && operation.closedAt
	const statuses = rowProps.asset.statuses
	const colorOf = useCallback(
		(status: AssetSheetStatus | null) =>
			statuses.find((row) => status?.statusId != null && row.id === status.statusId)?.color ??
			statuses.find((row) => status?.code != null && row.code === status.code)?.color ??
			NO_STATUS_COLOR,
		[statuses],
	)
	const history = useAssetHistory({
		operationId,
		assetId: rowProps.asset.row.id,
		anchor: closedAt ? new Date(closedAt) : now,
		live: !closedAt,
		now,
		colorOf,
	})

	const here = history.here
	// biome-ignore lint/correctness/useExhaustiveDependencies: once per chosen point, not per render of the workspace.
	useEffect(() => {
		if (here) ws.panMapTo({ lat: here.lat, lon: here.lon })
	}, [here?.lat, here?.lon])

	return (
		<AssetSheetHistory
			band={history.band}
			colorOf={colorOf}
			filter={history.filter}
			onFilter={history.setFilter}
			events={history.events}
			state={history.state}
			hasMore={history.hasMore}
			onLoadMore={history.loadMore}
			now={now}
			selectedId={history.selectedId}
			onSelect={history.select}
			onOpenThread={rowProps.handlers.onMessage}
		/>
	)
}
