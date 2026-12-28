import { useQuery } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '@/hooks/use-now'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import type { AssetRowItemProps } from '../asset-row-item'
import { useOperationWorkspace } from '../workspace-context'
import type { AssetSheetTab } from './asset-sheet-search'
import { AssetSheetTrips } from './asset-sheet-trips'
import { useAssetTrips } from './asset-sheet-trips-data'

const TAB_KEYS = { now: 'tabNow', trips: 'tabTrips', history: 'tabHistory' } as const
const routeApi = getRouteApi('/app-layout/operations/$operationId/operation-map-layout/equipes')

// The tabs a viewer gets. The Observateur only « Maintenant », a
// closed Operation only « Trajets » and « Historique » (capture 16).
export function sheetTabs(closed: boolean, viewer: boolean): AssetSheetTab[] {
	return [...(closed ? [] : ['now' as const]), ...(viewer ? [] : (['trips', 'history'] as const))]
}

export function useAssetSheetTab(closed: boolean, viewer: boolean) {
	const navigate = useNavigate()
	const { tab: asked } = routeApi.useSearch()
	const tabs = sheetTabs(closed, viewer)
	const tab = asked && tabs.includes(asked) ? asked : tabs[0]
	const setTab = (next: AssetSheetTab) =>
		navigate({
			to: '.',
			search: (prev: Record<string, unknown>) => ({ ...prev, tab: next }),
			replace: true,
		})
	return { tabs, tab, setTab }
}

export function AssetSheetTabList({
	tabs,
	tab,
	onChange,
}: {
	tabs: AssetSheetTab[]
	tab: AssetSheetTab | undefined
	onChange: (tab: AssetSheetTab) => void
}) {
	const { t } = useTranslation()
	const label = (tab: AssetSheetTab) => t(`workspace.assetSheet.${TAB_KEYS[tab]}`)
	return (
		<div role="tablist" className="mt-3 flex border-b px-4">
			{tabs.map((candidate) => (
				<button
					key={candidate}
					type="button"
					role="tab"
					aria-selected={candidate === tab}
					className={cn(
						'flex-1 border-b-2 px-4 py-2 text-sm',
						candidate === tab
							? 'border-primary font-semibold'
							: 'border-transparent text-muted-foreground',
					)}
					onClick={() => onChange(candidate)}
				>
					{label(candidate)}
				</button>
			))}
		</div>
	)
}

// The « Trajets » panel, with its reads: mounted only while the tab is shown.
export function AssetSheetTripsPanel({
	rowProps,
	onFadeMarker,
}: {
	rowProps: AssetRowItemProps
	onFadeMarker: (fade: boolean) => void
}) {
	const ws = useOperationWorkspace()
	const trpc = useTRPC()
	const now = new Date(useNow(30_000))
	const { operation, operationId } = ws
	const closedAt = operation?.status === 'CLOSED' && operation.closedAt
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { data: experimental } = useQuery(trpc.instanceAdmin.amExperimental.queryOptions())
	const statuses = rowProps.asset.statuses
	const colorOf = (code: string) => statuses.find((status) => status.code === code)?.color
	const position = rowProps.asset.position
	const trips = useAssetTrips({
		operationId,
		assetId: rowProps.asset.row.id,
		anchor: closedAt ? new Date(closedAt) : now,
		live: !closedAt,
		position: position
			? { lat: position.lat, lon: position.lon, capturedAt: new Date(position.lastCapturedAt) }
			: null,
		colorFor: (dispatched) =>
			colorOf(dispatched ? 'en_route' : 'available') ?? (dispatched ? '#2563eb' : '#16a34a'),
	})
	useEffect(() => {
		onFadeMarker(trips.fadesMarker)
		return () => onFadeMarker(false)
	}, [trips.fadesMarker, onFadeMarker])

	return (
		<AssetSheetTrips
			days={trips.days}
			empty={trips.empty}
			now={now}
			canLoadDayBefore={trips.canLoadDayBefore}
			onLoadDayBefore={trips.loadDayBefore}
			openId={trips.openId}
			openPath={trips.openPath}
			onChoose={trips.choose}
			showAll={trips.showAll}
			onToggleShowAll={trips.toggleShowAll}
			places={pois ?? []}
			currentAt={position ? new Date(position.lastCapturedAt) : null}
			replayOperationId={experimental?.experimental ? operationId : null}
		/>
	)
}
