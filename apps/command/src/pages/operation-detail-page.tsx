import { Outlet, useLocation } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { RouteNotFound } from '@/components/route-not-found'
import { Alert } from '@/components/ui/alert'
import { useTimeTravelPlayback } from '@/hooks/use-time-travel-playback'
import { useWorkspaceDialogs } from '@/hooks/use-workspace-dialogs'
import { useReplayStartAt } from '@/lib/replay-start-at'
import { useCompactLayout } from '@/lib/use-compact-layout'

import { IconRail } from './operation-workspace/icon-rail'
import { NoPerimeterPrompt } from './operation-workspace/no-perimeter-prompt'
import { OperationEndBanner } from './operation-workspace/operation-end-banner'
import { OperationMap } from './operation-workspace/operation-map'
import { liveMapProps, replayMapState } from './operation-workspace/operation-map-live-props'
import { OperationOpeningBanner } from './operation-workspace/operation-opening-banner'
import { WorkspaceAlertsBanner } from './operation-workspace/phone/phone-alerts-banner'
import {
	MAP_BOX_CLASS,
	MAP_LAYOUT_CLASS,
	useWorkspaceLayout,
} from './operation-workspace/phone/phone-layout'
import { OperationShellHeader } from './operation-workspace/phone/phone-operation-header'
import { RoutingLegendFor } from './operation-workspace/phone/phone-routing-legend'
import { PhoneBottomBar } from './operation-workspace/phone/phone-selection-bar'
import { PhoneTabFrame } from './operation-workspace/phone/phone-tab-frame'
import { usePhoneReplayTouch } from './operation-workspace/phone/use-phone-replay-touch'
import { ReplayControls } from './operation-workspace/replay-controls'
import { RoutingMapLayer } from './operation-workspace/routing/routing-map-layer'
import {
	OperationWorkspaceProvider,
	useOperationWorkspace,
	useProvideOperationWorkspace,
} from './operation-workspace/workspace-context'
import { WorkspaceDialogs } from './operation-workspace/workspace-dialogs'

// Pure `ws` → panel wiring, moved to operation-tabs.tsx; re-exported here.
export {
	OperationEquipesTab,
	OperationJournalTab,
	OperationMessagesTab,
	OperationPoiTab,
	OperationTimeTravelTab,
} from './operation-workspace/operation-tabs'

// Parent layout: header, rail or bottom bar, shared dialogs, then the tabs.
export function OperationDetailPage() {
	const { t } = useTranslation()
	const compact = useCompactLayout()
	const ws = useProvideOperationWorkspace()
	const { operation, operationNotFound, operationIsError, refetchOperation, operationId } = ws
	const dialogs = useWorkspaceDialogs(ws)

	// Only once the lookup confirmed there is no such Operation. Another failure
	// gets a Retry; FORBIDDEN/NOT_FOUND reach the route's error guard (workspace-context).
	if (operationNotFound) return <RouteNotFound />
	if (operationIsError) {
		return (
			<div className="flex h-full flex-1 items-center justify-center p-6">
				<QueryState
					isError
					onRetry={() => void refetchOperation()}
					errorLabel={t('operations.detail.loadError')}
				/>
			</div>
		)
	}
	if (!operation) return null

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<OperationShellHeader compact={compact} ws={ws} operation={operation} />
			<OperationEndBanner
				operation={operation}
				trial={ws.organization?.tier === 'TRIAL'}
				canExport={ws.canManageOps}
			/>
			<OperationOpeningBanner ws={ws} compact={compact} />
			<WorkspaceAlertsBanner
				compact={compact}
				operationId={operationId}
				access={ws}
				assets={ws.assets ?? []}
				members={ws.members ?? []}
				onShowOnMap={ws.showOnMap}
			/>

			{ws.readOnly && (
				<Alert variant="destructive" className="m-3">
					{t('operations.readOnly')}
				</Alert>
			)}

			<div className="flex min-h-0 flex-1">
				{!compact && <IconRail operationId={operationId} operationName={operation.name} />}
				<OperationWorkspaceProvider value={ws}>
					<Outlet />
				</OperationWorkspaceProvider>
			</div>
			{compact && <PhoneBottomBar ws={ws} />}
			<WorkspaceDialogs
				operationId={operationId}
				state={dialogs.state}
				onClose={dialogs.close}
				poiTypes={ws.poiTypes ?? []}
				assets={ws.assets ?? []}
				teams={ws.teams ?? []}
				statuses={ws.statuses ?? []}
				assetTypes={ws.assetTypes ?? []}
				zoneTypes={ws.zoneTypes ?? []}
				selectedAssetIds={ws.selectedAssetIds}
				onAssetSelectionCleared={ws.clearAssetSelection}
			/>
		</div>
	)
}

// Pathless layout for the map tabs: one OperationMap kept mounted, drives the Rejeu.
export function OperationMapLayout() {
	const layout = useWorkspaceLayout()
	const ws = useOperationWorkspace()
	const tab = useLocation({ select: (l) => l.pathname.split('/').pop() })
	const isTimeTravel = tab === 'timeTravel'

	const { operation, operationId } = ws
	const operationStart = operation?.activatedAt ? new Date(operation.activatedAt).getTime() : null
	const playback = useTimeTravelPlayback({ isActive: isTimeTravel, operationId, operationStart })
	useReplayStartAt(isTimeTravel, playback.scrubCommit) // « Rejouer » on a Trajet
	const replayTouch = usePhoneReplayTouch(layout, isTimeTravel, ws.touchMoyen)

	if (!operation) return null
	const { lat, lon, zoom } = ws
	const live = liveMapProps(isTimeTravel, ws)
	const replay = replayMapState(isTimeTravel, playback)
	const initialCenter = lat !== undefined && lon !== undefined ? { lat, lon } : undefined

	return (
		<div className={MAP_LAYOUT_CLASS[layout]} data-map-layout>
			<PhoneTabFrame layout={layout} segment={tab} sheet={ws.phoneSheet}>
				<Outlet />
			</PhoneTabFrame>
			<div className={MAP_BOX_CLASS[layout]}>
				<OperationMap
					operationId={operationId}
					organizationId={operation.owningOrganizationId}
					assets={ws.assets ?? []}
					statuses={ws.statuses ?? []}
					assetTypes={ws.assetTypes ?? []}
					poiTypes={ws.poiTypes ?? []}
					zoneTypes={ws.zoneTypes ?? []}
					selectedAssetIds={ws.selectedAssetIds}
					onToggleSelect={replayTouch.onTouch} // A phone opens the sheet
					onAddToSelection={ws.addAssetsToSelection}
					{...live}
					isReadOnlyViewer={ws.isReadOnlyViewer}
					onDrawModeChange={ws.setDrawModeActive}
					drawZoneTypeId={ws.drawZoneTypeId}
					onDrawZoneTypeIdChange={ws.setDrawZoneTypeId}
					perimeter={operation.perimeter}
					onDrawPerimeterModeChange={ws.setDrawPerimeterActive}
					initialCenter={initialCenter}
					initialZoom={zoom}
					onViewStateChange={ws.handleMapViewStateChange}
					onDeletePoi={ws.setDeletingPoi}
					onAssignPoi={ws.setAssigningPoi}
					onEditPoi={ws.setEditingPoi}
					onEditAsset={ws.setEditingAsset}
					onDeleteAsset={ws.setDeletingAsset}
					onDeleteAssets={ws.setDeletingAssetIds}
					onDeleteZone={ws.setDeletingZone}
					onAssignPoiToAsset={(ids) => ws.setAssigningPoiToAssetIds(ids)}
					onAssignPoiToSelection={(ids) => ws.setAssigningPoiToAssetIds(ids)}
					onClearSelection={ws.clearAssetSelection}
					hoveredAssetId={ws.hoveredAssetId}
					filteredOutAssetIds={ws.filteredOutAssetIds}
					onHoverAsset={ws.setHoveredAssetId}
					myMessageIdentity={ws.myMessageIdentity}
					onOpenMessageThread={ws.openMessageThread}
					replay={replay}
					replayTab={isTimeTravel}
					onMapBoundsChange={ws.setMapBounds}
					bottomInset={ws.phoneSheet.mapInset}
					routingLayer={
						tab === 'routing' ? (
							<RoutingMapLayer operationId={operationId} assets={ws.assets ?? []} />
						) : null
					}
				/>
				{tab === 'routing' && <RoutingLegendFor layout={layout} inset={ws.phoneSheet.mapInset} />}
				{!isTimeTravel && <NoPerimeterPrompt />}
				{isTimeTravel && (
					<ReplayControls
						{...{ layout, operationStart, playback }}
						touchedAssetId={replayTouch.touchedAssetId}
						onCloseTouched={replayTouch.close}
					/>
				)}
			</div>
		</div>
	)
}
