import { Footprints } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { AssetRowActions } from './asset-row-actions'
import { ALARM_CARD_CLASS } from './asset-row-chips'
import { AlarmCell, StatusCells } from './asset-row-compact-cells'
import { ALL_COMPACT_COLUMNS, CompactName, MessagesCell } from './asset-row-compact-columns'
import type { AssetRowItemProps } from './asset-row-item'
import { NoUserIcon } from './no-user'
import { gestureOf } from './selection-gestures'

// A Moyen on 24 px: same gestures as its card (click selects,
// hover shows Localiser and « … »), no crew. Nobody assigned: its pictogram after the name.
export function AssetRowCompact(props: AssetRowItemProps) {
	const { t } = useTranslation()
	const { row, statuses, soloOuting, alarm, position, crew, unreadMessages = 0 } = props.asset
	const { selected, isReadOnlyViewer, hovered } = props.presentation
	const columns = props.presentation.compactColumns ?? ALL_COMPACT_COLUMNS
	const { onToggleSelect, onHover } = props.handlers
	const status = statuses.find((s) => s.id === row.statusId)

	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: the hidden checkbox below is the keyboard path.
		<div
			data-testid="asset-row"
			data-asset-id={row.id}
			onClick={onToggleSelect}
			onMouseEnter={() => onHover?.(true)}
			onMouseLeave={() => onHover?.(false)}
			className={cn(
				'group/row relative flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-1.5 text-[11px] transition-opacity',
				row.temporary ? 'bg-muted' : 'bg-card',
				selected && 'border-primary',
				hovered && 'bg-accent/30 ring-1 ring-primary/60',
				'has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring',
				alarm && ALARM_CARD_CLASS,
			)}
		>
			<input
				type="checkbox"
				className="sr-only"
				checked={selected}
				onChange={(event) => onToggleSelect(gestureOf(event))}
				onClick={(event) => event.stopPropagation()}
				aria-label={row.name}
			/>
			<span
				aria-hidden
				data-testid="asset-row-status-band"
				className="h-4 w-1 shrink-0 rounded-sm bg-muted-foreground/30"
				style={status ? { backgroundColor: status.color } : undefined}
			/>
			<span className="relative flex min-w-0 flex-1 items-center gap-1 self-stretch">
				<CompactName name={row.name} />
				{soloOuting && (
					<Footprints
						data-testid="compact-solo-icon"
						className="size-3 shrink-0 text-muted-foreground"
						aria-label={t('workspace.soloOuting.badge')}
					/>
				)}
				{crew.length === 0 && <NoUserIcon />}
				{/* Inside the name's box: it covers the name's end and no other column. */}
				<span
					className={cn(
						'pointer-events-none absolute inset-y-0 right-0 flex items-center gap-0.5 pl-1 opacity-0',
						row.temporary ? 'bg-muted' : 'bg-card',
						'group-hover/row:pointer-events-auto group-hover/row:opacity-100',
						'group-focus-within/row:pointer-events-auto group-focus-within/row:opacity-100',
						isReadOnlyViewer && !position && 'hidden',
					)}
				>
					<AssetRowActions {...props} />
				</span>
			</span>
			{columns.messages && <MessagesCell count={unreadMessages} />}
			{alarm ? (
				<AlarmCell asset={props.asset} alarm={alarm} />
			) : (
				<StatusCells asset={props.asset} eta={columns.eta} />
			)}
		</div>
	)
}
