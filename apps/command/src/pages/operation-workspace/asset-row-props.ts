import type { DispatchProgress } from '@/lib/dispatch-progress'
import { isAttenuatedAsset } from '@/lib/moyen-alarm'
import { canEditOrganizationEntity } from '@/lib/organization-edit-scope'
import type { RouterOutputs } from '@/lib/trpc'

import type { CompactColumns } from './asset-row-compact-columns'
import type { AssetRowItemProps, UserPresence } from './asset-row-item'
import type { AssignPickerHandler } from './assign-picker'
import type { AssetRow, MemberRow } from './dialogs'
import {
	type MessageIdentity,
	type ThreadTarget,
	assetThreadTarget,
	canWriteThread,
} from './messages-panel-helpers'
import { moveToTeamFor } from './phone/move-to-team-button'
import type { SelectGesture } from './selection-gestures'
import type { useSoloOutingControls } from './solo-outing-controls'

type AssignmentRow = RouterOutputs['assignment']['listActive'][number]
type AssetPositionRow = RouterOutputs['position']['listCurrent'][number]

// What Pilotage knows and can do for each Moyen, gathered once per render.
export interface AssetRowContext {
	operationId: string
	statuses: AssetRowItemProps['asset']['statuses']
	assetTypes: AssetRowItemProps['asset']['assetTypes']
	crewByAsset: Map<string, AssignmentRow[]>
	presenceByUser: Map<string, UserPresence>
	positionByAsset: Map<string, AssetPositionRow>
	dispatchProgressByAsset: Map<string, DispatchProgress | null>
	hasActiveDestination: (assetId: string) => boolean
	soloOutings: ReturnType<typeof useSoloOutingControls>
	unreadByAsset: Map<string, number>
	compactColumns: CompactColumns
	selectedAssetIds: Set<string>
	hoveredAssetId: string | null | undefined
	editMode: boolean
	canManage: boolean
	myMembership: MemberRow | null // Whose Organisation's Moyens one may edit
	isReadOnlyViewer: boolean
	isExpanded: (assetId: string) => boolean
	myMessageIdentity: MessageIdentity | null
	select: (assetId: string, gesture?: SelectGesture) => void
	onHoverAsset?: (assetId: string | null) => void
	toggleExpand: (assetId: string) => void
	recallDestination: (assetId: string) => void
	onSendSelectionToPoi?: (assetIds: string[]) => void
	assignPersonFor: (assetId: string) => AssignPickerHandler | null
	onEditAsset: (asset: AssetRow) => void
	onDeleteAsset: (asset: AssetRow) => void
	onViewOnMap: (assetId: string) => void
	// Null on a closed Operation, which refuses manual positions.
	placeOnMapFor: (assetId: string) => (() => void) | null
	placeByCoordinatesFor: (assetId: string) => (() => void) | null
	updateAsset: (input: { id: string; statusId?: string; teamId?: string | null }) => void
	teams?: { id: string; name: string }[] // « Changer d'équipe » on a phone
	unassignUser: (input: { operationId: string; userId: string }) => void
	viewDebugPositions: (asset: AssetRow) => void
	onOpenMessageThread: (target: ThreadTarget) => void
	// Absent outside the workspace (public link) and on a closed Operation.
	onOpenSheet?: (assetId: string, personId?: string) => void
}

// The card, the compact row and the sheet of one Moyen read the same props.
export function assetRowProps(asset: AssetRow, ctx: AssetRowContext): AssetRowItemProps {
	const alarm = ctx.soloOutings.alarmByAsset.get(asset.id)
	const { canManage, isReadOnlyViewer, soloOutings, onSendSelectionToPoi, onOpenSheet } = ctx
	const thread = assetThreadTarget(asset.id)
	return {
		asset: {
			row: asset,
			statuses: ctx.statuses,
			assetTypes: ctx.assetTypes,
			crew: ctx.crewByAsset.get(asset.id) ?? [],
			presenceByUser: ctx.presenceByUser,
			position: ctx.positionByAsset.get(asset.id),
			dispatchProgress: ctx.dispatchProgressByAsset.get(asset.id) ?? null,
			soloOuting: soloOutings.outingByAsset.get(asset.id),
			alarm,
			unreadMessages: ctx.unreadByAsset.get(asset.id),
		},
		presentation: {
			selected: ctx.selectedAssetIds.has(asset.id),
			editMode: ctx.editMode,
			canManage,
			editRefused: !canEditOrganizationEntity(ctx.myMembership, asset.organizationId),
			isReadOnlyViewer,
			expanded: ctx.isExpanded(asset.id),
			attenuated: isAttenuatedAsset(asset.id, ctx.selectedAssetIds, ctx.hoveredAssetId, !!alarm),
			hovered: ctx.hoveredAssetId === asset.id,
			compactColumns: ctx.compactColumns,
		},
		handlers: {
			onToggleSelect: (gesture) => ctx.select(asset.id, gesture),
			onHover: (h) => ctx.onHoverAsset?.(h ? asset.id : null),
			onStartSoloOuting: soloOutings.onStart ? () => soloOutings.onStart?.(asset.id) : null,
			onEndSoloOuting: soloOutings.onEnd ? () => soloOutings.onEnd?.(asset.id) : null,
			onToggleExpand: () => ctx.toggleExpand(asset.id),
			onRecallDestination:
				canManage && ctx.hasActiveDestination(asset.id)
					? () => ctx.recallDestination(asset.id)
					: null,
			onSendToPoi:
				canManage && !isReadOnlyViewer && onSendSelectionToPoi
					? () => onSendSelectionToPoi([asset.id])
					: null,
			assignPerson: ctx.assignPersonFor(asset.id),
			onEdit: () => ctx.onEditAsset(asset),
			onDelete: () => ctx.onDeleteAsset(asset),
			onViewOnMap: () => ctx.onViewOnMap(asset.id),
			onPlaceOnMap: ctx.placeOnMapFor(asset.id),
			onPlaceByCoordinates: ctx.placeByCoordinatesFor(asset.id),
			onChangeStatus: (statusId) => ctx.updateAsset({ id: asset.id, statusId }),
			onRemoveFromTeam: () => ctx.updateAsset({ id: asset.id, teamId: null }),
			moveToTeam: moveToTeamFor(asset.id, ctx),
			onUnassignUser: (userId) => ctx.unassignUser({ operationId: ctx.operationId, userId }),
			onViewDebugPositions: () => ctx.viewDebugPositions(asset),
			onMessage: canWriteThread(ctx.myMessageIdentity, thread, asset.organizationId)
				? () => ctx.onOpenMessageThread(thread)
				: null,
			onOpenSheet: onOpenSheet && !ctx.editMode ? () => onOpenSheet(asset.id) : null,
			onOpenPerson: onOpenSheet && !ctx.editMode ? (user) => onOpenSheet(asset.id, user) : null,
		},
	}
}
