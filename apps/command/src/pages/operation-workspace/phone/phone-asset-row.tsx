import { MessageSquare } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { statusChip } from '@/lib/status-badge-style'
import { cn } from '@/lib/utils'

import { ALARM_CARD_CLASS } from '../asset-row-chips'
import type { AssetRowItemProps } from '../asset-row-item'
import { AssetRowSecondaryLine } from '../asset-row-secondary-line'
import { formatUnreadBadge } from '../unread-messages-helpers'

// One line per Moyen on a phone: pictogram, name, then status and context
// (the desktop card's line 2), unread messages at the end. Touching the line opens
// the sheet, where « Localiser » and « ⋯ » are; while selecting, it ticks the Moyen instead.
export function PhoneAssetRow({
	asset,
	presentation,
	handlers,
	selecting,
}: AssetRowItemProps & { selecting: boolean }) {
	const { t } = useTranslation()
	const { row, statuses, assetTypes, crew, presenceByUser, position, alarm } = asset
	const { selected } = presentation
	const status = statuses.find((s) => s.id === row.statusId)
	const assetType = assetTypes.find((type) => type.id === row.assetTypeId)
	const TypeIcon = (assetType && ICON_COMPONENTS[assetType.icon]) ?? ICON_COMPONENTS.Truck
	const pictogram = statusChip(
		status?.color,
		'flex size-10 shrink-0 items-center justify-center rounded-lg',
	)
	const unread = formatUnreadBadge(asset.unreadMessages ?? 0)
	const open = handlers.onOpenSheet ?? handlers.onViewOnMap
	const batteries = crew.flatMap(({ userId }) => {
		const level = userId ? presenceByUser.get(userId)?.batteryLevel : null
		return level == null ? [] : [level]
	})

	return (
		// biome-ignore lint/a11y/useSemanticElements: the line holds a checkbox, a button cannot.
		<div
			role="button"
			tabIndex={0}
			data-testid="phone-asset-row"
			data-asset-id={row.id}
			aria-pressed={selecting ? selected : undefined}
			aria-label={row.name}
			onClick={() => (selecting ? handlers.onToggleSelect() : open())}
			onKeyDown={(event) => {
				if (event.key !== 'Enter' && event.key !== ' ') return
				event.preventDefault()
				if (selecting) handlers.onToggleSelect()
				else open()
			}}
			className={cn(
				'flex min-h-15 w-full cursor-pointer items-center gap-3 border-b px-4 py-2 text-left outline-none focus-visible:bg-accent',
				alarm ? ALARM_CARD_CLASS : selecting && selected && 'bg-primary/10',
			)}
		>
			{selecting && (
				<input
					type="checkbox"
					tabIndex={-1}
					checked={selected}
					readOnly
					aria-hidden
					className="pointer-events-none size-5 shrink-0 accent-primary"
				/>
			)}
			<span aria-hidden {...pictogram}>
				<TypeIcon className="size-5" />
			</span>
			{/* At 360 px the line is shorter than on the desktop card: the destination's distance
			   is clipped with it instead of running over « Vu il y a » or the unread count. */}
			<div className="min-w-0 flex-1 overflow-hidden [&_[data-testid=moyen-destination]]:overflow-hidden">
				<p className="truncate text-base font-medium">{row.name}</p>
				<AssetRowSecondaryLine
					status={status}
					dispatch={asset.dispatchProgress}
					lowestBattery={batteries.length > 0 ? Math.min(...batteries) : null}
					lastCapturedAt={position ? new Date(position.lastCapturedAt) : undefined}
					soloOuting={asset.soloOuting}
					alarm={alarm}
				/>
			</div>
			{unread && (
				<span
					data-testid="phone-asset-row-unread"
					aria-label={t('workspace.compact.unread', { count: asset.unreadMessages })}
					className="flex shrink-0 items-center gap-1 rounded-full bg-foreground px-2 py-0.5 text-sm font-semibold text-background"
				>
					<MessageSquare aria-hidden className="size-4" />
					{unread}
				</span>
			)}
		</div>
	)
}
