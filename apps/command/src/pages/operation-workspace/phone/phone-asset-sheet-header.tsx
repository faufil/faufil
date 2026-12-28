import { formatAgeSince } from '@faufil/i18n'
import { MapPin, MessageSquare, X } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { Button } from '@/components/ui/button'
import { statusChip } from '@/lib/status-badge-style'

import { AssetRowActions } from '../asset-row-actions'
import type { AssetRowItemProps } from '../asset-row-item'
import type { AssetSheetNowData } from '../asset-sheet/asset-sheet-types'

// The top of a Moyen's sheet on a phone (maquette 2557, capture 03): its
// pictogram, name, Équipe and last position, a cross to close, then « Envoyer » (« Changer de
// POI » while it has a destination) as the main button, « Message », Localiser and « … ». The
// status moves to the first line of « Maintenant » (phone-asset-sheet-now.tsx).
export function PhoneAssetSheetHeader({
	rowProps,
	teamName,
	data,
	onClose,
	titleRef,
	withActions = true,
}: {
	rowProps: AssetRowItemProps
	teamName: string | null
	data: AssetSheetNowData
	onClose: () => void
	titleRef: Ref<HTMLHeadingElement>
	withActions?: boolean
}) {
	const { t } = useTranslation()
	const { row, assetTypes, statuses } = rowProps.asset
	const assetType = assetTypes.find((type) => type.id === row.assetTypeId)
	const TypeIcon = (assetType && ICON_COMPONENTS[assetType.icon]) ?? ICON_COMPONENTS.Truck
	const status = statuses.find((s) => s.id === row.statusId)
	const tile = status
		? statusChip(status.color, 'flex size-10 shrink-0 items-center justify-center rounded-lg')
		: {
				className: 'flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted',
				style: undefined,
			}
	const seen = data.position
		? t('workspace.phone.assetSheet.seen', {
				ago: t('workspace.assetSheet.ago', {
					age: formatAgeSince(t, data.position.capturedAt, data.now),
				}),
			})
		: null
	const subtitle = [teamName ?? assetType?.name, seen].filter(Boolean).join(' · ')

	return (
		<div className="space-y-3 px-4 pt-1 pb-3">
			<div className="flex items-center gap-3">
				<span {...tile}>
					<TypeIcon className="size-5" aria-hidden />
				</span>
				<div className="min-w-0 flex-1">
					<h2 ref={titleRef} tabIndex={-1} className="truncate text-lg font-semibold outline-none">
						{row.name}
					</h2>
					{subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
				</div>
				<Button
					variant="ghost"
					size="icon"
					className="-me-2 shrink-0"
					aria-label={t('workspace.phone.assetSheet.close')}
					onClick={onClose}
				>
					<X />
				</Button>
			</div>
			{withActions && <PhoneSheetButtons rowProps={rowProps} hasDestination={!!data.destination} />}
		</div>
	)
}

function PhoneSheetButtons({
	rowProps,
	hasDestination,
}: { rowProps: AssetRowItemProps; hasDestination: boolean }) {
	const { t } = useTranslation()
	const { onSendToPoi, onMessage } = rowProps.handlers
	const unread = rowProps.asset.unreadMessages
	// Below 340 px of width « Message » keeps only its icon, so « Changer de POI » is never cut.
	return (
		<div className="@container flex items-center gap-2">
			{onSendToPoi && (
				<Button className="h-10 min-w-0 flex-1" onClick={onSendToPoi}>
					<MapPin />
					<span className="truncate">
						{t(
							hasDestination ? 'workspace.phone.assetSheet.changePoi' : 'workspace.assetSheet.send',
						)}
					</span>
				</Button>
			)}
			{onMessage && (
				<Button
					variant="outline"
					className={onSendToPoi ? 'h-10 shrink-0' : 'h-10 min-w-0 flex-1'}
					onClick={onMessage}
				>
					<MessageSquare />
					<span className={onSendToPoi ? 'sr-only @min-[340px]:not-sr-only' : undefined}>
						{t('workspace.messages.action')}
					</span>
					{unread ? (
						<span
							className="ms-1 rounded-full bg-foreground px-1.5 text-xs text-background"
							aria-label={t('workspace.assetSheet.unread', { count: unread })}
						>
							{unread}
						</span>
					) : null}
				</Button>
			)}
			<AssetRowActions {...rowProps} variant="sheet" />
		</div>
	)
}
