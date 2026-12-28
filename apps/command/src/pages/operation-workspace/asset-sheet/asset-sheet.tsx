import { useEffect, useRef, useState } from 'react'

import type { RouterOutputs } from '@/lib/trpc'

import type { AssetRowItemProps } from '../asset-row-item'
import type { AssetRow, TeamRow } from '../dialogs'
import { PhoneAssetSheetFollower } from '../phone/phone-asset-sheet-follower'
import { PhoneAssetSheetHeader } from '../phone/phone-asset-sheet-header'
import { PhoneAssetSheetNow } from '../phone/phone-asset-sheet-now'
import { useWorkspaceLayout } from '../phone/phone-layout'
import { useOperationWorkspace } from '../workspace-context'
import { useSheetActions } from './asset-sheet-actions'
import { useAssetSheetNowData } from './asset-sheet-data'
import { AssetSheetHeader } from './asset-sheet-header'
import { AssetSheetHistoryPanel } from './asset-sheet-history-panel'
import { focusAssetRow, useSheetMap } from './asset-sheet-map'
import { AssetSheetNow } from './asset-sheet-now'
import { AssetSheetTabList, AssetSheetTripsPanel, useAssetSheetTab } from './asset-sheet-tabs'

type ActivePoiAssignmentRow = RouterOutputs['poiAssignment']['listActive'][number]

export interface AssetSheetProps {
	operationId: string
	// The same props as the Moyen's card in the list (asset-row-props.ts).
	rowProps: AssetRowItemProps
	teams: TeamRow[]
	assets: AssetRow[]
	activeAssignment: ActivePoiAssignmentRow | undefined
	onClose: () => void
	// The Moyens the map fades while the sheet is open.
	onFadeAssets?: (ids: ReadonlySet<string>) => void
}

// The sheet of a Moyen in the list's place, the map at its size.
export function AssetSheet(props: AssetSheetProps) {
	const { operationId, rowProps, teams, assets, onClose } = props
	const ws = useOperationWorkspace()
	const assetId = rowProps.asset.row.id
	const titleRef = useRef<HTMLHeadingElement>(null)
	const closed = ws.operation?.status === 'CLOSED'
	const { tabs, tab, setTab } = useAssetSheetTab(closed, ws.isReadOnlyViewer)
	const [fadeSelf, setFadeSelf] = useState(false)
	const { data, tour } = useAssetSheetNowData({
		operationId,
		rowProps,
		activeAssignment: props.activeAssignment,
		canReadPast: !ws.isReadOnlyViewer,
	})
	const actions = useSheetActions(operationId, rowProps, assets, tour, ws.canManageOps)
	const phone = useWorkspaceLayout() === 'phone'
	useSheetMap(assetId, rowProps, assets, ws, props.onFadeAssets, fadeSelf && tab === 'trips')

	useEffect(() => {
		titleRef.current?.focus()
		// Back in the list, focus returns to the Moyen's « … », where the sheet was opened.
		return () => {
			setTimeout(() => focusAssetRow(assetId))
		}
	}, [assetId])

	const teamName = teams.find((team) => team.id === rowProps.asset.row.teamId)?.name ?? null
	const headerProps = { ...rowProps, handlers: { ...rowProps.handlers, onOpenSheet: null } }
	const nowActions = {
		...actions,
		onOpenTrips: tabs.includes('trips') ? () => setTab('trips') : null,
	}
	return (
		<div className="absolute inset-0 overflow-y-auto bg-background" data-testid="asset-sheet">
			{phone && <PhoneAssetSheetFollower assetId={assetId} phoneSheet={ws.phoneSheet} />}
			{phone ? (
				<PhoneAssetSheetHeader
					rowProps={headerProps}
					teamName={teamName}
					data={data}
					onClose={onClose}
					titleRef={titleRef}
					withActions={!closed}
				/>
			) : (
				<AssetSheetHeader
					rowProps={headerProps}
					teamName={teamName}
					onClose={onClose}
					titleRef={titleRef}
					withActions={!closed}
				/>
			)}
			<AssetSheetTabList tabs={tabs} tab={tab} onChange={setTab} />
			<div role="tabpanel">
				{tab === 'now' &&
					(phone ? (
						<PhoneAssetSheetNow
							data={data}
							actions={nowActions}
							rowProps={rowProps}
							withActions={!closed}
						/>
					) : (
						<AssetSheetNow data={data} actions={nowActions} />
					))}
				{tab === 'trips' && <AssetSheetTripsPanel rowProps={rowProps} onFadeMarker={setFadeSelf} />}
				{tab === 'history' && <AssetSheetHistoryPanel rowProps={rowProps} />}
			</div>
		</div>
	)
}
