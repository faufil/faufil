import { GripVertical, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { statusChip } from '@/lib/status-badge-style'
import type { RouterOutputs } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { AssetRowActions } from './asset-row-actions'
import { AssetRowEditActions } from './asset-row-edit-actions'
import type { AssetRowItemProps } from './asset-row-item'
import { type SelectGesture, gestureOf } from './selection-gestures'

type StatusRow = RouterOutputs['assetStatus']['list'][number]

// (capture 6) — edit mode's « Ajouter un moyen » under a Team: dashed, no fill, full width.
export const ADD_ASSET_TRIGGER_CLASS =
	'w-full border border-dashed border-muted-foreground/40 bg-transparent font-normal text-muted-foreground shadow-none hover:bg-accent hover:text-foreground'

// The Type pictogram on a light fill of the status colour,
// icon in that colour (neutral when the Moyen has no status).
function StatusPastille({
	status,
	children,
}: { status: StatusRow | undefined; children: ReactNode }) {
	const base = 'relative flex size-6 shrink-0 items-center justify-center rounded'
	const look = status
		? statusChip(status.color, base)
		: { className: cn(base, 'bg-muted text-muted-foreground'), style: undefined }
	return <span {...look}>{children}</span>
}

export function SelectionControl({
	editMode,
	selected,
	status,
	TypeIcon,
	name,
	dragAttributes,
	onToggleSelect,
}: {
	editMode: boolean
	selected: boolean
	status: StatusRow | undefined
	TypeIcon: LucideIcon
	name: string
	dragAttributes: object
	onToggleSelect: (gesture: SelectGesture) => void
}) {
	const { t } = useTranslation()
	if (editMode) {
		// (capture 6) — the drag handle, then the pastille: selection does not
		// apply while editing, so the pastille is only the Moyen's picture here.
		return (
			<>
				<button
					type="button"
					{...dragAttributes}
					aria-label={t('workspace.equipes.dragHandle')}
					className="flex h-6 shrink-0 cursor-grab items-center active:cursor-grabbing"
				>
					<GripVertical className="size-4 text-muted-foreground" />
				</button>
				<StatusPastille status={status}>
					<TypeIcon aria-hidden className="size-3.5" />
				</StatusPastille>
			</>
		)
	}
	// No permanent checkbox: the pastille doubles as the
	// selection control, showing the Type icon by default and swapping to a
	// checkbox on hover/focus/selected. The checkbox stays in the DOM so it is
	// reachable and operable by keyboard (Tab + Space) regardless of hover state.
	return (
		<StatusPastille status={status}>
			<TypeIcon
				aria-hidden
				className={cn(
					'size-3.5',
					selected && 'invisible',
					'group-hover/row:invisible group-focus-within/row:invisible',
				)}
			/>
			<input
				type="checkbox"
				checked={selected}
				onChange={(event) => onToggleSelect(gestureOf(event))}
				onClick={(event) => event.stopPropagation()}
				aria-label={name}
				className={cn(
					'absolute inset-0 m-auto size-3.5 cursor-pointer',
					!selected &&
						'opacity-0 focus:opacity-100 group-hover/row:opacity-100 group-focus-within/row:opacity-100',
				)}
			/>
		</StatusPastille>
	)
}

// The end of a Moyen card's line 1. Editing (capture 6): see AssetRowEditActions.
// Otherwise Localiser and « … », opaque, on hover/focus, wide enough to hide the crew photos.
export function AssetRowLineEnd(props: AssetRowItemProps) {
	const { crew, row } = props.asset
	if (props.presentation.editMode) return <AssetRowEditActions {...props} />
	return (
		<div
			className={cn(
				'pointer-events-none absolute inset-y-0 flex min-w-21 items-center justify-end gap-0.5 pl-4 opacity-0 transition-opacity',
				crew.length > 0 ? 'right-6' : 'right-0',
				row.temporary ? 'bg-muted' : 'bg-card',
				'group-hover/row:pointer-events-auto group-hover/row:opacity-100',
				'group-focus-within/row:pointer-events-auto group-focus-within/row:opacity-100',
			)}
		>
			<AssetRowActions {...props} />
		</div>
	)
}
