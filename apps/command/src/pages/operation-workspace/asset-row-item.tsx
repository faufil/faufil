import { useDraggable, useDroppable } from '@dnd-kit/core'
import { ChevronDown, GripVertical } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { CrewAvatars } from '@/components/person-avatar'
import type { AssetTypeRow } from '@/components/type-dialogs'
import { Button } from '@/components/ui/button'
import type { DispatchProgress } from '@/lib/dispatch-progress'
import type { MoyenAlarm } from '@/lib/moyen-alarm'
import type { RouterOutputs } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import type { SoloOutingRow } from './alert-presentation'
import { AssetCrewPanel, type UserPresence } from './asset-crew-panel'
export type { UserPresence }
import { rowBodyClass, rowCardClass } from './asset-row-classes'
import type { CompactColumns } from './asset-row-compact-columns'
import { AssetRowLineEnd, SelectionControl } from './asset-row-line-parts'
import { AssetRowSecondaryLine } from './asset-row-secondary-line'
import type { AssignPickerHandler } from './assign-picker'
import type { AssetRow, TeamRow } from './dialogs'
import { TeamHeaderAction, TeamTitle } from './team-box-parts'

type StatusRow = RouterOutputs['assetStatus']['list'][number]
type AssignmentRow = RouterOutputs['assignment']['listActive'][number]
type AssetPositionRow = RouterOutputs['position']['listCurrent'][number]

// The row's 27 props, grouped by nature instead of transported flat: a
// 30-line `<AssetRowItem …>` of individually-named props at the call site was the
// real readability problem, not this component's own body length.
export interface AssetRowItemProps {
	asset: {
		row: AssetRow
		statuses: StatusRow[]
		assetTypes: AssetTypeRow[]
		crew: AssignmentRow[]
		presenceByUser: Map<string, UserPresence>
		position: AssetPositionRow | undefined
		// Destination, distance and arrival of the Moyen's active Dépêche, for line 2.
		dispatchProgress: DispatchProgress | null
		// The Moyen's active Sortie en solo, when it has one.
		soloOuting?: SoloOutingRow
		// The open SOS / Check-in manqué / Signal perdu Alerte: red pill, tinted card.
		alarm?: MoyenAlarm
		unreadMessages?: number // Unread in the Moyen's own fil (compact row)
	}
	presentation: {
		selected: boolean
		editMode: boolean
		canManage: boolean
		editRefused?: boolean // The server refuses an edit (asset-row-menu-items.tsx)
		// An Observateur sees no write affordance at all here,
		// unlike canManage-false MEMBER/ACTEUR who still see theirs (disabled, never hidden).
		isReadOnlyViewer: boolean
		expanded: boolean
		attenuated?: boolean
		hovered?: boolean
		compactColumns?: CompactColumns // Compact row only
	}
	handlers: {
		onToggleSelect: (gesture?: import('./selection-gestures').SelectGesture) => void
		onToggleExpand: () => void
		// Set when the Moyen has an active destination the viewer can manage:
		// "Annuler la destination" in the menu and the recall button on the progress bar.
		onRecallDestination: (() => void) | null
		onSendToPoi?: (() => void) | null // The POI picker for this Moyen; null hides it
		onOpenSheet?: (() => void) | null // « Voir la fiche »; null hides it
		onOpenPerson?: ((userId: string) => void) | null // A crew member's sheet
		// « Affecter une personne » without dragging; null hides it (Observateur).
		assignPerson?: AssignPickerHandler | null
		onEdit: () => void
		onDelete: () => void
		onViewOnMap: () => void
		onPlaceOnMap: (() => void) | null // Null on a closed Operation.
		onPlaceByCoordinates?: (() => void) | null // Same rights
		onChangeStatus: (statusId: string) => void
		onRemoveFromTeam: () => void
		moveToTeam?: import('./phone/move-to-team-button').MoveToTeam // Phone only
		onUnassignUser: (userId: string) => void
		onViewDebugPositions: () => void
		// Null when the caller can't write into this Moyen's fil
		// (`canWriteMessage`, computed by the parent): the menu item is omitted, not disabled.
		onMessage: (() => void) | null
		onHover?: (hovered: boolean) => void
		// Null when the caller cannot start (or, with a Sortie running, end) one.
		onStartSoloOuting?: (() => void) | null
		onEndSoloOuting?: (() => void) | null
	}
}

function crewMembers(crew: AssignmentRow[]) {
	return crew.flatMap(({ userId, userName, userImage }) =>
		userId ? [{ id: userId, name: userName, image: userImage }] : [],
	)
}

function lowestBatteryOf(
	crew: AssignmentRow[],
	presenceByUser: AssetRowItemProps['asset']['presenceByUser'],
): number | null {
	const levels = crew.flatMap((assignment) => {
		const level = assignment.userId ? presenceByUser.get(assignment.userId)?.batteryLevel : null
		return level == null ? [] : [level]
	})
	return levels.length > 0 ? Math.min(...levels) : null
}

export function AssetRowItem({ asset, presentation, handlers }: AssetRowItemProps) {
	const { t } = useTranslation()
	const {
		row,
		statuses,
		assetTypes,
		crew,
		presenceByUser,
		position,
		dispatchProgress,
		soloOuting,
		alarm,
	} = asset
	const { selected, editMode, expanded, attenuated, hovered, editRefused } = presentation
	const { onToggleSelect, onToggleExpand, onUnassignUser, onHover } = handlers

	const status = statuses.find((s) => s.id === row.statusId)
	const assetType = assetTypes.find(
		(assetTypeCandidate) => assetTypeCandidate.id === row.assetTypeId,
	)
	// A `temporary` Moyen stands in for a single joining User (not a
	// durable multi-crew resource): it keeps a distinct, muted fill so an operator
	// reads it as "one person" at a glance. It is no longer borderless/backgroundless
	// (that earlier choice is reversed): the card itself is now the
	// click target for selection, and a card with no fill/border offers neither a
	// surface to click nor a shape to border in `--primary` once selected.
	const isTemporary = row.temporary
	// The lowest battery among the crew who reported one (line 2, « Disponible »).
	const lowestCrewBattery = lowestBatteryOf(crew, presenceByUser)
	// An unrecognized icon key (down-level app version, see @faufil/domain's
	// icon.ts) must fall back the same as a missing Type, never render `undefined`.
	const TypeIcon = (assetType && ICON_COMPONENTS[assetType.icon]) ?? ICON_COMPONENTS.Truck

	const {
		attributes,
		listeners,
		setNodeRef: setDragRef,
		isDragging,
	} = useDraggable({
		id: `asset:${row.id}`,
		data: { type: 'asset' as const, assetId: row.id },
		disabled: !editMode || editRefused,
	})
	const { setNodeRef: setDropRef, isOver } = useDroppable({
		id: `asset-drop:${row.id}`,
		data: { type: 'asset' as const, assetId: row.id },
	})

	return (
		<div
			ref={setDropRef}
			data-testid="asset-row"
			data-asset-id={row.id}
			// Mirrors dnd-kit's own `isOver` into the DOM so a test can wait for the
			// aimed Moyen to be the elected drop zone before releasing, rather than
			// releasing on a timer and discovering afterwards that the drop went nowhere.
			// It is also precisely the state the drop fix is about (under the pointer, not under
			// the dragged row), so asserting on it tests the thing that matters.
			data-drop-over={isOver ? 'true' : undefined}
			onMouseEnter={() => onHover?.(true)}
			onMouseLeave={() => onHover?.(false)}
			className={rowCardClass({ isTemporary, selected, isOver, hovered })}
		>
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: keyboard access to selection
			   goes through the pastille checkbox below (native Tab + Space), which stays
			   in the DOM regardless of hover state — this onClick is a mouse-only
			   convenience over the same `onToggleSelect`. */}
			<div
				ref={setDragRef}
				// The row itself is the click target for selection
				// (outside edit mode, where drag-and-drop takes the click instead): every
				// descendant that must NOT select — the pastille/checkbox, the hover-only
				// action icons — stops propagation on its own click.
				onClick={editMode ? undefined : onToggleSelect}
				className={rowBodyClass({
					editMode,
					expanded,
					faded: isDragging || attenuated,
					alarm: !!alarm,
				})}
			>
				{/* The status colour as a 5 px band on the card's left edge.
				   Not while editing: the pastille alone carries the status (capture 6). */}
				{status && !editMode && (
					<span
						aria-hidden
						data-testid="asset-row-status-band"
						className="absolute inset-y-0 left-0 w-[5px]"
						style={{ backgroundColor: status.color }}
					/>
				)}
				<SelectionControl
					editMode={editMode}
					selected={selected}
					status={status}
					TypeIcon={TypeIcon}
					name={row.name}
					dragAttributes={{ ...attributes, ...listeners }}
					onToggleSelect={onToggleSelect}
				/>
				<div className="min-w-0 flex-1">
					{/* Line 1: name, unread slot, crew chevron. Localiser and «…» land on
						   the end of this line only (opaque, hover/focus), so line 2 is never covered. */}
					<div className="relative flex items-center gap-1.5 text-sm">
						<span className="flex-1 truncate font-medium" title={row.name}>
							{row.name}
						</span>
						{/* A folded card's crew photos, before the chevron; Localiser and « … »
						   cover them on hover/focus. */}
						{!expanded && !editMode && <CrewAvatars crew={crewMembers(crew)} />}
						{crew.length > 0 && (
							<Button
								variant="ghost"
								size="icon-xs"
								className="shrink-0"
								aria-label={t('workspace.equipes.expandCrew')}
								onClick={(event) => {
									event.stopPropagation()
									onToggleExpand()
								}}
							>
								<ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />
							</Button>
						)}
						<AssetRowLineEnd asset={asset} presentation={presentation} handlers={handlers} />
					</div>
					{!editMode && (
						<AssetRowSecondaryLine
							status={status}
							dispatch={dispatchProgress}
							lowestBattery={lowestCrewBattery}
							lastCapturedAt={position ? new Date(position.lastCapturedAt) : undefined}
							soloOuting={soloOuting}
							alarm={alarm}
						/>
					)}
				</div>
			</div>
			{expanded && (
				// One continuous full-width panel (not indented, no per-row
				// chip backgrounds anymore) joined flush to the asset row's own
				// flat-bottomed corners above, matching the mockup's usersListStyle.
				// `data-testid` so a test can tell "this row's crew is open" from
				// "it is closed". The toggle's accessible name is the same in both states
				// (only the chevron rotates), so a blind click is a toggle, not an open —
				// `equipes-drag-drop` was closing a row it meant to open, then reporting the
				// crew as missing.
				<AssetCrewPanel
					crew={crew}
					presenceByUser={presenceByUser}
					editMode={editMode && !editRefused}
					isTemporary={isTemporary}
					onUnassignUser={onUnassignUser}
					onOpenPerson={handlers.onOpenPerson ?? null}
				/>
			)}
		</div>
	)
}

export function TeamBox({
	team,
	children,
	editMode,
	onDeleteTeam,
	onMessage,
	assetIds,
	availability,
	selectedAssetIds,
	onToggleSelect,
	compact = false,
}: {
	team: TeamRow | null
	children: ReactNode
	editMode: boolean
	onDeleteTeam?: () => void
	// Null both in edit mode (the header already swaps to the delete
	// action) and when the caller can't write into this Team's fil.
	onMessage?: (() => void) | null
	// The Team's own Moyens, to drive the header checkbox's
	// select-all/deselect-all/indeterminate state. Not shown in edit mode, where
	// selection doesn't apply (the pastille is a drag handle there instead).
	assetIds: string[]
	// « X dispo sur N » counts the whole Team, whatever the filter shows (`assetIds`).
	availability: { available: number; total: number }
	selectedAssetIds: Set<string>
	onToggleSelect: (assetId: string) => void
	// The rows stack flat, without the box that frames the cards.
	compact?: boolean
}) {
	const { t } = useTranslation()
	const { setNodeRef, isOver } = useDroppable({
		id: `team-drop:${team?.id ?? 'none'}`,
		data: { type: 'team' as const, teamId: team?.id ?? null },
	})
	// Reordering the Teams themselves. Only a real Team is draggable
	// (the "sans équipe" pseudo-group, `team: null`, isn't a Team row and has no
	// position of its own); `team-drop:{id}` above stays this same box's drop target,
	// now doing double duty for both "drop a Moyen here" and "drop a Team here to
	// reorder" — `handleDragEnd` tells the two apart by the dragged item's own type.
	const {
		attributes,
		listeners,
		setNodeRef: setDragRef,
		isDragging,
	} = useDraggable({
		id: `team:${team?.id ?? 'none'}`,
		data: { type: 'team' as const, teamId: team?.id ?? null },
		disabled: !editMode || !team,
	})

	// A Team without a Moyen is only shown while editing.
	if (!editMode && team && assetIds.length === 0) return null

	return (
		<div
			data-testid="team-box"
			data-team-id={team?.id ?? ''}
			className={cn('flex flex-col', compact ? 'gap-0.5' : 'gap-1.5', isDragging && 'opacity-40')}
		>
			<div className="flex items-center justify-between">
				<div className="flex items-center gap-1.5">
					{editMode && team && (
						<button
							ref={setDragRef}
							type="button"
							{...attributes}
							{...listeners}
							aria-label={t('workspace.equipes.dragHandle')}
							className="flex shrink-0 cursor-grab items-center active:cursor-grabbing"
						>
							<GripVertical className="size-3.5 text-muted-foreground" />
						</button>
					)}
					<TeamTitle
						team={team}
						editMode={editMode}
						assetIds={assetIds}
						availability={availability}
						selectedAssetIds={selectedAssetIds}
						onToggleSelect={onToggleSelect}
					/>
				</div>
				<TeamHeaderAction
					editMode={editMode}
					hasTeam={team !== null}
					onMessage={onMessage}
					onDeleteTeam={onDeleteTeam}
				/>
			</div>
			<div
				ref={setNodeRef}
				className={cn(
					'flex flex-col',
					compact ? 'gap-0.5' : 'gap-1 rounded-lg',
					isOver && 'ring-2 ring-ring',
				)}
			>
				{/* A Team with no Moyen used to render this box with nothing in
				   it at all, an empty padded rectangle read as a stuck loading skeleton.
				   Mirrors the crew list's own noUsers empty state just below. */}
				{assetIds.length === 0 && (
					<p className="px-1 py-1 text-xs text-muted-foreground">
						{t('workspace.equipes.noAssets')}
					</p>
				)}
				{children}
			</div>
		</div>
	)
}

// A dashed drop zone that only appears while a User is being dragged.
// Dropping a User here creates a temporary personal Moyen: `teamId: null` = the
// "sans équipe" zone, a Team id = that Team's "ajouter à l'équipe" zone.
export function TempTeamDropZone({ teamId, label }: { teamId: string | null; label: string }) {
	const { setNodeRef, isOver } = useDroppable({
		id: `temp-team-drop:${teamId ?? 'none'}`,
		data: { type: 'temp-team' as const, teamId },
	})
	return (
		<div
			ref={setNodeRef}
			data-testid="temp-team-drop-zone"
			data-team-id={teamId ?? ''}
			className={cn(
				'rounded-md border border-dashed border-muted-foreground/40 px-2 py-1.5 text-center text-xs text-muted-foreground transition-colors',
				isOver && 'border-primary bg-accent/30 text-foreground ring-2 ring-ring',
			)}
		>
			{label}
		</div>
	)
}
