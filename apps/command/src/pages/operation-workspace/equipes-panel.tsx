import { DndContext, DragOverlay } from '@dnd-kit/core'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import type { AssetTypeRow } from '@/components/type-dialogs'
import type { RouterOutputs } from '@/lib/trpc'

import { temporaryAssetOrganization } from './add-people/add-people-rules'
import { useAddPeopleWindow } from './add-people/use-add-people-window'
import {
	type ArchiveTemporaryAssetCandidate,
	ArchiveTemporaryAssetDialog,
} from './archive-temporary-asset-dialog'
import { AssetRowCompact } from './asset-row-compact'
import { AssetRowItem } from './asset-row-item'
import { type AssetRowContext, assetRowProps } from './asset-row-props'
import { AssetSheetLayer, listFilterPublisher } from './asset-sheet/asset-sheet-layer'
import { AssetDebugPositionsDialog } from './debug-positions-dialog'
import type { AssetRow, MemberRow, ParticipatingOrganizationRow, TeamRow } from './dialogs'
import { DeleteTeamDialog } from './dialogs/delete-team-dialog'
import { DragPreview } from './drag-preview'
import { equipesCollisionDetection } from './equipes-dnd-collision'
import { EquipesFilterBar } from './equipes-filter-bar'
import { EquipesPanelHeader } from './equipes-panel-header'
import {
	EquipesTeamList,
	groupBy,
	memberPoolState,
	splitAssetsByTeam,
	useEquipesLiveData,
} from './equipes-panel-parts'
import { visibleTeamsOf } from './equipes-visible-teams'
import {
	type MessageIdentity,
	type ThreadTarget,
	canWriteThread,
	teamThreadTarget,
} from './messages-panel-helpers'
import {
	type PhonePilotage,
	PhonePilotageBody,
	usePhonePilotageLayout,
} from './phone/phone-pilotage-body'
import { usePlaceByCoordinates } from './place-by-coordinates/use-place-by-coordinates'
import { displayedAssetOrder } from './selection-gestures'
import { useSoloOutingControls } from './solo-outing-controls'
import { UnassignedMembersPool } from './unassigned-members-pool'
import { useAssetRangeSelection } from './use-asset-range-selection'
import { useAssignWithoutDrag } from './use-assign-without-drag'
import { useCompactColumns } from './use-compact-columns'
import { useCompactView } from './use-compact-view'
import { useEquipesDnd } from './use-equipes-dnd'
import { useEquipesFilter } from './use-equipes-filter'
import { useEquipesMutations } from './use-equipes-mutations'
import { useExpandedAssets } from './use-expanded-assets'
import { useFilterZone } from './use-filter-zone'
import { usePlaceOnMap } from './use-place-on-map'

type StatusRow = RouterOutputs['assetStatus']['list'][number]
type AssignmentRow = RouterOutputs['assignment']['listActive'][number]

interface EquipesPanelProps {
	operationId: string
	organizationId: string
	teams: TeamRow[]
	// `team.list`'s own error state, distinct from "no teams yet".
	teamsIsError: boolean
	onRetryTeams: () => void
	assets: AssetRow[]
	statuses: StatusRow[]
	assetTypes: AssetTypeRow[]
	members: MemberRow[]
	// The caller's own Operation membership: its organizationId (not the owning one
	// above) scopes « Ajouter des personnes ».
	myMembership: MemberRow | null
	// The participating Organizations, for the window's choice and names.
	organizations: ParticipatingOrganizationRow[]
	// ADMIN is only offered to an Operation Admin (server-enforced too).
	isOperationAdmin: boolean
	activeAssignments: AssignmentRow[]
	selectedAssetIds: Set<string>
	// The map's viewport center (the page's `lat`/`lon` search params); undefined before the
	// map ever reported one, when "Placer sur la carte" falls back to DEFAULT_MAP_CENTER.
	viewportCenter: { lat: number; lon: number } | undefined
	onToggleSelect: (assetId: string) => void
	// Maj + clic over a range and Ctrl + A add to the selection.
	onAddToSelection?: (assetIds: readonly string[]) => void
	onViewOnMap: (assetId: string) => void
	onEditAsset: (asset: AssetRow) => void
	onDeleteAsset: (asset: AssetRow) => void
	canManage: boolean
	// Bubbles the debug positions dialog's Moyen (or none) up to the page, so the
	// sibling OperationMap draws its raw per-user lines. The dialog itself stays here.
	onDebugPositionsAssetChange: (assetId: string | null) => void
	hoveredAssetId?: string | null
	onHoverAsset?: (assetId: string | null) => void
	// An Observateur sees no write affordance; MEMBER/ACTEUR
	// keep theirs, disabled where refused (see AssetRowItem).
	isReadOnlyViewer: boolean
	// The caller's own Message identity and the handoff to open
	// the Messages panel on a given fil (workspace-context.tsx's `openMessageThread`).
	myMessageIdentity: MessageIdentity | null
	onOpenMessageThread: (target: ThreadTarget) => void
	soloOutingEnabled?: boolean // The Operation allows Sorties en solo on a Moyen.
	operationClosed: boolean // A closed Operation refuses "Placer sur la carte".
	// The Moyens the filter rules out, published so the map can fade them (and
	// emptied when this panel unmounts: the filter is lost on leaving the tab).
	onFilteredOutAssetIdsChange?: (ids: ReadonlySet<string>) => void
	// Opens the POI picker for the given Moyens (« Envoyer vers un POI »).
	onSendSelectionToPoi?: (assetIds: string[]) => void
	// The open sheet of a Moyen, which takes the list's place. None on a public link.
	sheet?: import('./asset-sheet/use-asset-sheet-route').AssetSheetRoute // And a person's
	// The selection mode and « Modifier » on a phone (workspace only).
	phone?: PhonePilotage
}

export function EquipesPanel({
	operationId,
	organizationId,
	teams,
	teamsIsError,
	onRetryTeams,
	assets,
	statuses,
	assetTypes,
	members,
	myMembership,
	organizations,
	isOperationAdmin,
	activeAssignments,
	selectedAssetIds,
	viewportCenter,
	onToggleSelect,
	onAddToSelection,
	onViewOnMap,
	onEditAsset,
	onDeleteAsset,
	canManage,
	onDebugPositionsAssetChange,
	hoveredAssetId,
	onHoverAsset,
	myMessageIdentity,
	onOpenMessageThread,
	isReadOnlyViewer,
	soloOutingEnabled = false,
	operationClosed,
	onFilteredOutAssetIdsChange,
	onSendSelectionToPoi,
	sheet,
	phone,
}: EquipesPanelProps) {
	const { t } = useTranslation()
	const [editMode, setEditMode] = useState(false)
	const { compact, toggleCompact } = useCompactView()
	// Editing always shows the cards; leaving it returns to the chosen view.
	const showCompact = compact && !editMode
	const Row = showCompact ? AssetRowCompact : AssetRowItem
	// A phone has its own list, except in edit mode, whose cards have every button.
	const { phoneList, sensors } = usePhonePilotageLayout(editMode)
	const soloOutings = useSoloOutingControls({
		operationId,
		canManage: canManage && !isReadOnlyViewer,
		soloOutingEnabled,
		assetName: (assetId) => assets.find((a) => a.id === assetId)?.name ?? '',
	})
	const [deletingTeam, setDeletingTeam] = useState<TeamRow | null>(null)
	// A reassignment vacated a temporary Moyen with History: archive or keep it.
	const [pendingArchive, setPendingArchive] = useState<ArchiveTemporaryAssetCandidate | null>(null)
	const expanded = useExpandedAssets(assets)
	const [debugPositionsAsset, setDebugPositionsAsset] = useState<AssetRow | null>(null)
	// Leaving the tab skips the dialog's onOpenChange: clear the map's debug lines.
	useEffect(() => {
		return () => onDebugPositionsAssetChange(null)
	}, [onDebugPositionsAssetChange])

	const { activeAssignmentByAsset, positionByAsset, presenceByUser, dispatchProgressByAsset } =
		useEquipesLiveData(operationId, assets)

	const {
		updateAsset,
		reorderTeams,
		reorderAssets,
		assign,
		createTemporaryAssetForUser,
		unassign,
		recallDestination,
	} = useEquipesMutations({
		operationId,
		onAssigned: expanded.expand,
		onArchiveSuggested: setPendingArchive,
	})
	function handleRecallDestination(assetId: string) {
		const active = activeAssignmentByAsset.get(assetId)
		if (active) recallDestination.mutate({ id: active.id })
	}
	const placeOnMapFor = usePlaceOnMap({ operationId, viewportCenter, operationClosed })
	const byCoordinates = usePlaceByCoordinates({
		operationId,
		operationClosed,
		isReadOnlyViewer,
		assets,
		positionByAsset,
	})

	const crewByAsset = groupBy(activeAssignments, (assignment) => assignment.assetId)

	const sheetAsset = assets.find((a) => a.id === sheet?.assetId)
	// Suspended in edit mode: drag and drop needs every box. The sheet fades the map.
	const equipesFilter = useEquipesFilter({
		assets,
		teams,
		crew: activeAssignments,
		statuses,
		suspended: editMode,
		onFilteredOutChange: listFilterPublisher(sheetAsset, onFilteredOutAssetIdsChange),
	})
	const { filteredOut, filterActive } = equipesFilter
	const filterZone = useFilterZone()

	const { assetsByTeam, unassignedAssets } = splitAssetsByTeam(assets, filteredOut)
	const compactColumns = useCompactColumns(
		operationId,
		assets,
		filteredOut,
		statuses,
		dispatchProgressByAsset,
	)

	const teamsList = [...teams]
	const visibleTeams = visibleTeamsOf(teamsList, assetsByTeam, filterActive)
	const rangeSelect = useAssetRangeSelection({
		displayedIds: displayedAssetOrder(visibleTeams, assetsByTeam, unassignedAssets),
		enabled: !editMode,
		onToggleSelect,
		onAddToSelection,
	})

	const { activeDrag, isDraggingUser, handleDragStart, handleDragEnd, cancelDrag } = useEquipesDnd({
		assets,
		assetsByTeam,
		unassignedAssets,
		teamsList,
		onMoveAssetToTeam: (assetId, teamId) => updateAsset.mutate({ id: assetId, teamId }),
		onReorderAssets: ({ teamId, orderedIds }) =>
			reorderAssets.mutate({ operationId, teamId, orderedIds }),
		onReorderTeams: (orderedIds) => reorderTeams.mutate({ operationId, orderedIds }),
		onAssignUser: (userId, assetId) => assign.mutate({ operationId, userId, assetId }),
		onCreateTemporaryAssetForUser: (userId, teamId) =>
			createTemporaryAssetForUser.mutate({ operationId, organizationId, userId, teamId }),
	})
	const caller = {
		isAdmin: isOperationAdmin,
		myOrganizationId: myMembership?.organizationId,
		fallbackOrganizationId: organizationId,
	}
	const assignWithoutDrag = useAssignWithoutDrag({
		enabled: !isReadOnlyViewer,
		members,
		activeAssignments,
		assets,
		teams: teamsList,
		onAssign: (userId, assetId) => assign.mutate({ operationId, userId, assetId }),
		onCreateTemporaryAsset: (userId) =>
			createTemporaryAssetForUser.mutate({
				operationId,
				organizationId: temporaryAssetOrganization(members, userId, caller),
				userId,
				teamId: null,
			}),
	})
	const addPeople = useAddPeopleWindow({
		operationId,
		owningOrganizationId: organizationId,
		myMembership,
		isAdmin: isOperationAdmin,
		organizations,
		members,
		activeAssignments,
		assets,
		teams: teamsList,
		hiddenAssetIds: filteredOut,
		canManage,
		isReadOnlyViewer,
	})

	const rowContext: AssetRowContext = {
		operationId,
		statuses,
		assetTypes,
		crewByAsset,
		presenceByUser,
		positionByAsset,
		dispatchProgressByAsset,
		hasActiveDestination: (assetId) => activeAssignmentByAsset.has(assetId),
		soloOutings,
		unreadByAsset: compactColumns.unreadByAsset,
		compactColumns: compactColumns.columns,
		selectedAssetIds,
		hoveredAssetId,
		editMode,
		canManage,
		myMembership,
		isReadOnlyViewer,
		isExpanded: expanded.isExpanded,
		myMessageIdentity,
		select: rangeSelect.select,
		onHoverAsset,
		toggleExpand: expanded.toggle,
		recallDestination: handleRecallDestination,
		onSendSelectionToPoi,
		assignPersonFor: assignWithoutDrag.forAsset,
		onEditAsset,
		onDeleteAsset,
		onViewOnMap,
		placeOnMapFor,
		placeByCoordinatesFor: byCoordinates.forAsset,
		updateAsset: (input) => updateAsset.mutate(input),
		teams: teamsList,
		unassignUser: (input) => unassign.mutate(input),
		viewDebugPositions: (asset) => {
			setDebugPositionsAsset(asset)
			onDebugPositionsAssetChange(asset.id)
		},
		onOpenMessageThread,
		onOpenSheet: sheet?.onOpen,
	}
	const renderAssetRow = (asset: AssetRow) => (
		<Row key={asset.id} {...assetRowProps(asset, rowContext)} />
	)
	const { unassignedMembers, showPool } = memberPoolState({
		activeAssignments,
		members,
		canAddMember: addPeople.available,
		editMode,
	})
	const isPanelEmpty = !(
		teamsList.length > 0 ||
		unassignedAssets.length > 0 ||
		filterActive ||
		showPool
	)
	function teamMessageHandler(team: TeamRow) {
		const target = teamThreadTarget(team.id)
		return canWriteThread(myMessageIdentity, target, team.organizationId)
			? () => onOpenMessageThread(target)
			: null
	}

	// Built here, not inside the return: its own conditions stay at the function's top level.
	const desktopColumn = (
		<>
			<EquipesPanelHeader
				editMode={editMode}
				canManage={canManage}
				operationId={operationId}
				organizationId={organizationId}
				assetCount={assets.length}
				allExpanded={expanded.allExpanded}
				onEndEditMode={() => setEditMode(false)}
				onStartEditMode={() => setEditMode(true)}
				onToggleExpandAll={expanded.toggleAll}
				compact={compact}
				onToggleCompact={toggleCompact}
				filters={{ ...filterZone, activeCount: equipesFilter.activeCount }}
				addPeople={addPeople.trigger}
			/>
			{!editMode && filterZone.open && assets.length > 0 && (
				<EquipesFilterBar
					chips={equipesFilter.chips}
					activeStatusIds={equipesFilter.filter.statusIds}
					query={equipesFilter.filter.query}
					onToggleStatus={equipesFilter.toggleStatus}
					onQueryChange={equipesFilter.setQuery}
					compact={showCompact}
					inputRef={filterZone.inputRef}
					onEscape={filterZone.close}
				/>
			)}
			<div className="flex-1 overflow-y-auto p-3">
				{teamsIsError ? (
					<QueryState isError onRetry={onRetryTeams} errorLabel={t('teams.loadError')} />
				) : isPanelEmpty ? (
					<p className="text-sm text-muted-foreground">{t('teams.empty')}</p>
				) : (
					<EquipesTeamList
						showCompact={showCompact}
						compactColumns={compactColumns.columns}
						isDraggingUser={isDraggingUser}
						editMode={editMode}
						canManage={canManage}
						operationId={operationId}
						organizationId={organizationId}
						teamsList={teamsList}
						visibleTeams={visibleTeams}
						assetsByTeam={assetsByTeam}
						unassignedAssets={unassignedAssets}
						assets={assets}
						statuses={statuses}
						assetTypes={assetTypes}
						selectedAssetIds={selectedAssetIds}
						onToggleSelect={onToggleSelect}
						onDeleteTeam={setDeletingTeam}
						teamMessageHandler={teamMessageHandler}
						renderAssetRow={renderAssetRow}
						hiddenCount={filterActive ? filteredOut.size : 0}
						onShowAll={equipesFilter.clear}
						pool={
							showPool ? (
								<UnassignedMembersPool
									unassignedMembers={unassignedMembers}
									presenceByUser={presenceByUser}
									onAddMember={addPeople.openFrom}
									assignMember={assignWithoutDrag.forMember}
								/>
							) : null
						}
					/>
				)}
			</div>
		</>
	)

	const column = phoneList ? (
		<PhonePilotageBody
			{...{ phone, equipesFilter, filterZone, canManage, rowContext, isPanelEmpty }}
			addPeople={addPeople.trigger}
			onStartEdit={() => setEditMode(true)}
			teams={visibleTeams}
			{...{ assetsByTeam, unassignedAssets, assets, statuses, selectedAssetIds }}
			onToggleSelect={onToggleSelect}
		/>
	) : (
		desktopColumn
	)

	return (
		<DndContext
			sensors={sensors}
			collisionDetection={equipesCollisionDetection}
			onDragStart={handleDragStart}
			onDragEnd={handleDragEnd}
			onDragCancel={cancelDrag}
		>
			{/* The list stays mounted under the sheet: its filters and scroll survive. */}
			<div
				ref={addPeople.anchorRef}
				{...rangeSelect.panelProps}
				inert={!!sheetAsset}
				className="flex h-full flex-col outline-none inert:invisible"
			>
				{column}
			</div>
			<AssetSheetLayer
				operationId={operationId}
				asset={sheetAsset}
				sheet={sheet}
				changeAssetFor={assignWithoutDrag.forMember}
				rowContext={rowContext}
				teams={teamsList}
				assets={assets}
				activeAssignmentByAsset={activeAssignmentByAsset}
				onFadeAssets={onFilteredOutAssetIdsChange}
			/>
			<DeleteTeamDialog
				team={deletingTeam}
				operationId={operationId}
				onOpenChange={(open) => !open && setDeletingTeam(null)}
			/>
			{soloOutings.dialogs}
			{addPeople.element}
			{byCoordinates.dialog}
			<AssetDebugPositionsDialog
				asset={debugPositionsAsset}
				operationId={operationId}
				onOpenChange={(open) => {
					if (open) return
					setDebugPositionsAsset(null)
					onDebugPositionsAssetChange(null)
				}}
			/>
			<ArchiveTemporaryAssetDialog
				candidate={pendingArchive}
				operationId={operationId}
				onClose={() => setPendingArchive(null)}
			/>

			{/* `width`/`height` are forced back to `auto`: dnd-kit otherwise sizes the
			    overlay wrapper to the dragged node's own (full-width) rect, which is
			    exactly the oversized collision box that elected the wrong Moyen. */}
			<DragOverlay style={{ width: 'auto', height: 'auto' }} dropAnimation={null}>
				{/* `data-testid` so an e2e drag can WAIT for dnd-kit to have actually
				    picked the item up, instead of guessing with a fixed `waitForTimeout`.
				    Those guesses are what made `equipes-drag-drop` flaky under full
				    concurrency: starved of CPU, the PointerSensor had not registered the
				    gesture by the time the test moved on, and the drop landed nowhere. */}
				<div data-testid="drag-overlay">
					<DragPreview
						activeDrag={activeDrag}
						members={members}
						activeAssignments={activeAssignments}
						teams={teamsList}
						assets={assets}
						assetTypes={assetTypes}
					/>
				</div>
			</DragOverlay>
		</DndContext>
	)
}
