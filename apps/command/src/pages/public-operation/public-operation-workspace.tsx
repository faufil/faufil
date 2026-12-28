// The public demo view's layout, mirroring OperationMapLayout: one
// OperationMap kept mounted, the active panel beside it, no router-driven tabs. Five tabs
// (Coordination/POI/Messages/Journal/Rejeu); no Demandes de changement nor Paramètres.
// Below 768 px, the workspace's phone layout: the map behind the panel, the
// bottom bar. One element tree in both, so a change of width remounts nothing.
import { useTranslation } from 'react-i18next'

import { FaufilLogo } from '@/components/faufil-logo'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTimeTravelPlayback } from '@/hooks/use-time-travel-playback'
import { EMPTY_REPLAY_STATE } from '@/lib/replay-track'
import { cn } from '@/lib/utils'
import { EquipesPanel } from '@/pages/operation-workspace/equipes-panel'
import { JournalPanel } from '@/pages/operation-workspace/journal-panel'
import { MessagesPanel } from '@/pages/operation-workspace/messages-panel'
import { OperationMap } from '@/pages/operation-workspace/operation-map'
import {
	MAP_BOX_CLASS,
	type WorkspaceLayout,
	useWorkspaceLayout,
} from '@/pages/operation-workspace/phone/phone-layout'
import { PhoneTabFrame } from '@/pages/operation-workspace/phone/phone-tab-frame'
import { usePhoneSheet } from '@/pages/operation-workspace/phone/use-phone-sheet'
import { PoiPanel } from '@/pages/operation-workspace/poi-panel'
import { ReplayControls } from '@/pages/operation-workspace/replay-controls'
import { viewCenterOf } from '@/pages/operation-workspace/view-center'

import { PublicLayersLegend } from './public-layers-legend'
import { PublicOperationErrorScreen } from './public-operation-screen'
import {
	PublicOperationWorkspaceProvider,
	type PublicWorkspaceTab,
	useProvidePublicOperationWorkspace,
	usePublicOperationWorkspace,
} from './public-operation-workspace-context'
import { PublicPhoneJournal, PublicPhoneMessages, PublicPhoneTabBar, TABS } from './public-phone'

function LeftPanel({ children }: { children: React.ReactNode }) {
	return <div className="w-[340px] shrink-0 overflow-hidden border-r">{children}</div>
}

function PublicRail() {
	const { t } = useTranslation()
	const ws = usePublicOperationWorkspace()

	const labels: Record<PublicWorkspaceTab, string> = {
		equipes: t('workspace.tabs.equipes'),
		poi: t('workspace.tabs.poi'),
		messages: t('workspace.tabs.messages'),
		journal: t('workspace.tabs.journal'),
		timeTravel: t('workspace.tabs.timeTravel'),
	}

	return (
		<nav className="flex w-14 shrink-0 flex-col items-center gap-1 border-r bg-muted/40 py-3">
			{TABS.map(({ id, icon: Icon }) => (
				<Tooltip key={id}>
					<TooltipTrigger asChild>
						<button
							type="button"
							aria-label={labels[id]}
							aria-pressed={ws.activeTab === id}
							onClick={() => ws.setActiveTab(id)}
							className={cn(
								'flex size-10 items-center justify-center rounded-lg transition-colors',
								ws.activeTab === id
									? 'bg-primary text-primary-foreground'
									: 'text-muted-foreground hover:bg-muted hover:text-foreground',
							)}
						>
							<Icon className="size-5 shrink-0" />
						</button>
					</TooltipTrigger>
					<TooltipContent side="right">{labels[id]}</TooltipContent>
				</Tooltip>
			))}
		</nav>
	)
}

// Messages and Journal have their own panel on a phone, over the whole screen.
function PublicTabPanel({ layout }: { layout: WorkspaceLayout }) {
	const { activeTab } = usePublicOperationWorkspace()
	if (layout === 'phone' && activeTab === 'messages') return <PublicPhoneMessages />
	if (layout === 'phone' && activeTab === 'journal') return <PublicPhoneJournal />
	return <PublicPanel />
}

function PublicPanel() {
	const ws = usePublicOperationWorkspace()
	if (!ws.operation?.owningOrganizationId) return null

	switch (ws.activeTab) {
		case 'equipes':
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
						// read-only by construction (`canManageOps: false` above):
						// "Ajouter un utilisateur" never renders here; these two are never fetched.
						organizations={[]}
						isOperationAdmin={false}
						activeAssignments={ws.activeAssignments ?? []}
						selectedAssetIds={ws.selectedAssetIds}
						viewportCenter={viewCenterOf(ws.mapBounds, ws.camera)}
						onToggleSelect={ws.toggleAssetSelection}
						onAddToSelection={ws.addAssetsToSelection}
						onFilteredOutAssetIdsChange={ws.setFilteredOutAssetIds}
						onViewOnMap={ws.handleViewOnMap}
						onEditAsset={ws.setEditingAsset}
						onDeleteAsset={ws.setDeletingAsset}
						canManage={ws.canManageOps}
						onDebugPositionsAssetChange={ws.setDebugPositionsAssetId}
						hoveredAssetId={ws.hoveredAssetId}
						onHoverAsset={ws.setHoveredAssetId}
						myMessageIdentity={ws.myMessageIdentity}
						onOpenMessageThread={ws.openMessageThread}
						isReadOnlyViewer
						operationClosed={ws.operation.status === 'CLOSED'}
					/>
				</LeftPanel>
			)
		case 'poi':
			return (
				<LeftPanel>
					<PoiPanel
						operationId={ws.operationId}
						poiTypes={ws.poiTypes ?? []}
						zoneTypes={ws.zoneTypes ?? []}
						viewportCenter={viewCenterOf(ws.mapBounds, ws.camera)}
						mapBounds={ws.mapBounds}
						canManage={ws.canManageOps}
						isReadOnlyViewer
						drawModeActive={false}
						onStartZoneDraw={ws.startZoneDraw}
						onCancelZoneDraw={ws.cancelZoneDraw}
						onDeletePoi={ws.setDeletingPoi}
						onAssignPoi={ws.setAssigningPoi}
						onEditPoi={ws.setEditingPoi}
						onDeleteZone={ws.setDeletingZone}
						onEditZone={ws.setEditingZone}
						onLocate={ws.locatePoiOrZone}
					/>
				</LeftPanel>
			)
		case 'messages':
			return (
				<MessagesPanel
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
					onRevealMap={() => ws.setActiveTab('equipes')} // The map folded behind
				/>
			)
		case 'journal':
			return (
				<LeftPanel>
					<JournalPanel operationId={ws.operationId} canManage={ws.canManageOps} />
				</LeftPanel>
			)
		case 'timeTravel':
			return null
	}
}

// Mirrors OperationMapLayout's own shape (operation-detail-page.tsx): one map,
// the active panel rendered beside it, time-travel driven the same way.
function PublicMapArea({ layout, bottomInset }: { layout: WorkspaceLayout; bottomInset: number }) {
	const ws = usePublicOperationWorkspace()
	const isTimeTravel = ws.activeTab === 'timeTravel'
	const operation = ws.operation
	const operationStart = operation?.activatedAt ? new Date(operation.activatedAt).getTime() : null

	const playback = useTimeTravelPlayback({
		isActive: isTimeTravel,
		operationId: ws.operationId,
		operationStart,
	})

	if (!operation) return null

	const replaying = isTimeTravel && !playback.isLive
	// Time travel shows the past: no follow, no locate.
	const liveTargets = isTimeTravel
		? { centeredAssetId: null, locateTarget: null }
		: { centeredAssetId: ws.centeredAssetId, locateTarget: ws.locateTarget }
	return (
		<div className={MAP_BOX_CLASS_PUBLIC[layout]}>
			<OperationMap
				operationId={ws.operationId}
				organizationId={operation.owningOrganizationId}
				assets={ws.assets ?? []}
				statuses={ws.statuses ?? []}
				assetTypes={ws.assetTypes ?? []}
				poiTypes={ws.poiTypes ?? []}
				zoneTypes={ws.zoneTypes ?? []}
				selectedAssetIds={ws.selectedAssetIds}
				onToggleSelect={ws.toggleAssetSelection}
				onAddToSelection={ws.addAssetsToSelection}
				filteredOutAssetIds={ws.filteredOutAssetIds}
				centeredAssetId={liveTargets.centeredAssetId}
				canManage={ws.canManageOps}
				operationClosed={operation.status === 'CLOSED'}
				isReadOnlyViewer
				drawModeActive={false}
				onDrawModeChange={ws.setDrawModeActive}
				drawZoneTypeId={ws.drawZoneTypeId}
				onDrawZoneTypeIdChange={() => {}}
				perimeter={operation.perimeter}
				drawPerimeterActive={false}
				onDrawPerimeterModeChange={ws.setDrawPerimeterActive}
				debugPositionsAssetId={null}
				initialCenter={undefined}
				initialZoom={undefined}
				onViewStateChange={ws.handleMapViewStateChange}
				onDeletePoi={ws.setDeletingPoi}
				onAssignPoi={ws.setAssigningPoi}
				onEditPoi={ws.setEditingPoi}
				onEditAsset={ws.setEditingAsset}
				onDeleteAsset={ws.setDeletingAsset}
				onDeleteAssets={ws.setDeletingAssetIds}
				onDeleteZone={ws.setDeletingZone}
				onAssignPoiToAsset={ws.setAssigningPoiToAssetIds}
				onAssignPoiToSelection={ws.setAssigningPoiToAssetIds}
				onClearSelection={ws.clearAssetSelection}
				hoveredAssetId={ws.hoveredAssetId}
				onHoverAsset={ws.setHoveredAssetId}
				myMessageIdentity={ws.myMessageIdentity}
				onOpenMessageThread={ws.openMessageThread}
				replay={replaying ? (playback.replayState ?? EMPTY_REPLAY_STATE) : null}
				replayTab={isTimeTravel}
				onMapBoundsChange={ws.setMapBounds}
				locateTarget={liveTargets.locateTarget}
				bottomInset={bottomInset}
			/>
			<PublicLayersLegend operationId={ws.operationId} />
			{isTimeTravel && (
				<ReplayControls
					{...{ layout, operationStart, playback }}
					touchedAssetId={null}
					onCloseTouched={() => {}}
				/>
			)}
		</div>
	)
}

// The map's box: as before on the desktop (wider than the workspace's own), behind it on a phone.
const MAP_BOX_CLASS_PUBLIC = {
	desktop: 'relative isolate min-w-[300px] flex-1',
	phone: MAP_BOX_CLASS.phone,
}
const ROW_CLASS = { desktop: 'relative flex min-w-0 flex-1', phone: 'relative min-w-0 flex-1' }

function PublicOperationWorkspaceInner() {
	const ws = usePublicOperationWorkspace()
	const layout = useWorkspaceLayout()
	const sheet = usePhoneSheet()
	return (
		// `dvh` on a phone: the browser's own bars come and go.
		<div className={cn('flex flex-col', layout === 'phone' ? 'h-dvh' : 'h-screen')}>
			<header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4">
				<FaufilLogo className="h-6 shrink-0" />
				<h1 className="truncate font-medium text-sm">{ws.operation?.name}</h1>
			</header>
			<div className="flex min-h-0 flex-1">
				{layout === 'desktop' && <PublicRail />}
				<div className={ROW_CLASS[layout]}>
					<PhoneTabFrame layout={layout} segment={ws.activeTab} sheet={sheet}>
						<PublicTabPanel layout={layout} />
					</PhoneTabFrame>
					<PublicMapArea layout={layout} bottomInset={sheet.mapInset} />
				</div>
			</div>
			{layout === 'phone' && <PublicPhoneTabBar />}
		</div>
	)
}

export function PublicOperationWorkspace({ operationId }: { operationId: string }) {
	const ws = useProvidePublicOperationWorkspace(operationId)

	// A valid session doesn't guarantee a live Operation: it could be deleted after the link was
	// shared. Never a blank page (public-operation-page.tsx, criterion 5). `!ws.operation` alone
	// (still loading) is the ordinary transient case: nothing to show yet, not an error.
	if (ws.operationNotFound) {
		return (
			<PublicOperationErrorScreen
				titleKey="publicOperation.invalidLinkTitle"
				bodyKey="publicOperation.invalidLinkBody"
			/>
		)
	}
	// `operation.get` failing (network, 500) used to leave `operation` `undefined` forever
	// (`operationNotFound` is for a confirmed-missing `null`), so this rendered nothing, for good.
	if (ws.operationIsError) {
		return (
			<PublicOperationErrorScreen
				titleKey="publicOperation.loadErrorTitle"
				bodyKey="publicOperation.loadErrorBody"
				onRetry={() => void ws.refetchOperation()}
			/>
		)
	}
	if (!ws.operation) return null

	return (
		<PublicOperationWorkspaceProvider value={ws}>
			<PublicOperationWorkspaceInner />
		</PublicOperationWorkspaceProvider>
	)
}
