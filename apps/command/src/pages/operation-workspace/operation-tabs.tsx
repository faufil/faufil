import { useAssetSheetRoute } from './asset-sheet/use-asset-sheet-route'
import { EquipesPanel } from './equipes-panel'
import { ImportBatchesPopoverSection } from './import-batches-popover-section'
import { JournalPanel } from './journal-panel'
import { LeftPanel } from './left-panel'
import { MessagesPanel } from './messages-panel'
import { PhoneJournalTab } from './phone/phone-journal-panel'
import { useWorkspaceLayout } from './phone/phone-layout'
import { PhoneMessagesPanel } from './phone/phone-messages-panel'
import { phonePilotage } from './phone/phone-pilotage-body'
import { PoiPanel } from './poi-panel'
import { useRevealPilotage } from './use-messages-map-fold'
import { viewCenterOf } from './view-center'
import { useOperationWorkspace } from './workspace-context'

// The left-panel tab routes, rendered into `OperationMapLayout`.

export function OperationEquipesTab() {
	const ws = useOperationWorkspace()
	const sheet = useAssetSheetRoute(ws.operationId, ws.assets)
	if (!ws.operation?.owningOrganizationId) return null
	return (
		<LeftPanel>
			<EquipesPanel
				operationId={ws.operationId}
				organizationId={ws.operation.owningOrganizationId}
				teams={ws.teams ?? []}
				teamsIsError={ws.teamsIsError}
				onRetryTeams={() => void ws.refetchTeams()}
				assets={ws.assets ?? []}
				statuses={ws.statuses ?? []}
				assetTypes={ws.assetTypes ?? []}
				members={ws.members ?? []}
				myMembership={ws.myMembership}
				organizations={ws.organizations ?? []}
				isOperationAdmin={ws.isOperationAdmin}
				activeAssignments={ws.activeAssignments ?? []}
				selectedAssetIds={ws.selectedAssetIds}
				viewportCenter={viewCenterOf(ws.mapBounds, ws)}
				onToggleSelect={ws.toggleAssetSelection}
				onAddToSelection={ws.addAssetsToSelection}
				onViewOnMap={ws.handleViewOnMap}
				onEditAsset={ws.setEditingAsset}
				onDeleteAsset={ws.setDeletingAsset}
				canManage={ws.canManageOps}
				onDebugPositionsAssetChange={ws.setDebugPositionsAssetId}
				hoveredAssetId={ws.hoveredAssetId}
				onHoverAsset={ws.setHoveredAssetId}
				onFilteredOutAssetIdsChange={ws.setFilteredOutAssetIds}
				onSendSelectionToPoi={ws.setAssigningPoiToAssetIds}
				myMessageIdentity={ws.myMessageIdentity}
				onOpenMessageThread={ws.openMessageThread}
				isReadOnlyViewer={ws.isReadOnlyViewer}
				soloOutingEnabled={ws.operation.soloOutingEnabled}
				operationClosed={ws.operation.status === 'CLOSED'}
				sheet={ws.operation.status === 'CLOSED' && ws.isReadOnlyViewer ? undefined : sheet}
				phone={phonePilotage(ws)}
			/>
		</LeftPanel>
	)
}

export function OperationPoiTab() {
	const ws = useOperationWorkspace()
	return (
		<LeftPanel>
			<PoiPanel
				operationId={ws.operationId}
				poiTypes={ws.poiTypes ?? []}
				zoneTypes={ws.zoneTypes ?? []}
				viewportCenter={viewCenterOf(ws.mapBounds, ws)}
				mapBounds={ws.mapBounds}
				canManage={ws.canManageOps}
				isReadOnlyViewer={ws.isReadOnlyViewer}
				drawModeActive={ws.drawModeActive}
				onStartZoneDraw={ws.startZoneDraw}
				onCancelZoneDraw={ws.cancelZoneDraw}
				onDeletePoi={ws.setDeletingPoi}
				onAssignPoi={ws.setAssigningPoi}
				onEditPoi={ws.setEditingPoi}
				onDeleteZone={ws.setDeletingZone}
				onEditZone={ws.setEditingZone}
				onLocate={ws.locatePoiOrZone}
				importBatchesSection={
					<ImportBatchesPopoverSection
						operationId={ws.operationId}
						activeRows={ws.importBatches.activeRows}
						archivedRows={ws.importBatches.archivedRows}
						visibleCount={ws.importBatches.visibleActiveCount}
						onToggleHidden={ws.importBatches.toggleHidden}
						onFrameBatch={ws.setFrameImportBatchId}
						canManage={ws.canManageOps}
					/>
				}
			/>
		</LeftPanel>
	)
}

// No `<LeftPanel>`: the panel sizes its own columns. Its own layout on a phone.
export function OperationMessagesTab() {
	const ws = useOperationWorkspace()
	const Panel = useWorkspaceLayout() === 'phone' ? PhoneMessagesPanel : MessagesPanel
	const revealPilotage = useRevealPilotage(ws.operationId) // The map folded on the desktop
	return (
		<Panel
			onRevealMap={revealPilotage}
			operationId={ws.operationId}
			teams={ws.teams ?? []}
			assets={ws.assets ?? []}
			myMessageIdentity={ws.myMessageIdentity}
			currentUserId={ws.currentUserId}
			drafts={ws.messageDrafts}
			pendingThread={ws.pendingMessageThread}
			onConsumePendingThread={ws.clearPendingMessageThread}
			onCenterOnAsset={ws.handleViewOnMap}
			onShowPointOnMap={ws.showOnMap}
		/>
	)
}

export function OperationJournalTab() {
	const ws = useOperationWorkspace()
	if (useWorkspaceLayout() === 'phone') return <PhoneJournalTab />
	return (
		<LeftPanel>
			<JournalPanel operationId={ws.operationId} canManage={ws.canManageOps} />
		</LeftPanel>
	)
}

// No left panel: the scrubber over the map, rendered by OperationMapLayout, is this tab's UI.
export function OperationTimeTravelTab() {
	return null
}
