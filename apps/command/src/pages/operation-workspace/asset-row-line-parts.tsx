import { Check, GripVertical, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { statusChip } from '@/lib/status-badge-style'
import type { RouterOutputs } from '@/lib/trpc'
import { cn } from '@/lib/utils'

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
	// The pastille always shows the Type icon. A 15 px dot in its bottom-right corner is the
	// selection control: shown on hover, focus and while selected, empty then green and ticked.
	// The checkbox stays in the DOM, invisible, so Tab reaches it and Space ticks it.
	return (
		<StatusPastille status={status}>
			<TypeIcon aria-hidden className="size-3.5" />
			<span
				className={cn(
					'-right-1 -bottom-1 absolute flex size-[15px] items-center justify-center rounded-full',
					// Its ring takes the card's fill, so the dot reads cut out of the pastille.
					'ring-2 ring-card',
					selected
						? 'bg-primary text-primary-foreground ring-primary-50 dark:ring-card'
						: 'border-[1.5px] border-muted-foreground bg-card opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100',
				)}
				data-testid="asset-row-select-dot"
			>
				<input
					type="checkbox"
					checked={selected}
					onChange={(event) => onToggleSelect(gestureOf(event))}
					onClick={(event) => event.stopPropagation()}
					aria-label={name}
					className="absolute inset-0 m-0 cursor-pointer appearance-none rounded-full"
				/>
				{selected && <Check aria-hidden strokeWidth={3} className="pointer-events-none size-2.5" />}
			</span>
		</StatusPastille>
	)
}
