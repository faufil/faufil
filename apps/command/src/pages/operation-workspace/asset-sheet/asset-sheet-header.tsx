import { ArrowLeft, MapPin, MessageSquare } from 'lucide-react'
import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-components'
import { Button } from '@/components/ui/button'
import { statusChip } from '@/lib/status-badge-style'

import { AssetRowActions } from '../asset-row-actions'
import type { AssetRowItemProps } from '../asset-row-item'
import { StatusPill } from './asset-sheet-status-pill'

// The top of a Moyen's sheet: « ← Pilotage », its pictogram, name, Équipe and type,
// its status (a menu for whoever manages), then « Envoyer », « Message », Localiser and « … ».
export function AssetSheetHeader({
	rowProps,
	teamName,
	onClose,
	titleRef,
	withActions = true,
}: {
	rowProps: AssetRowItemProps
	teamName: string | null
	onClose: () => void
	titleRef: Ref<HTMLHeadingElement>
	// A closed Operation's sheet has no gesture left (capture 16).
	withActions?: boolean
}) {
	const { t } = useTranslation()
	const { row, assetTypes, statuses, unreadMessages } = rowProps.asset
	const { canManage, isReadOnlyViewer, editRefused } = rowProps.presentation
	const { onSendToPoi, onMessage } = rowProps.handlers
	const assetType = assetTypes.find((type) => type.id === row.assetTypeId)
	const TypeIcon = (assetType && ICON_COMPONENTS[assetType.icon]) ?? ICON_COMPONENTS.Truck
	const status = statuses.find((s) => s.id === row.statusId)
	const tile = status
		? statusChip(status.color, 'flex size-9 shrink-0 items-center justify-center rounded-md')
		: {
				className: 'flex size-9 shrink-0 items-center justify-center rounded-md bg-muted',
				style: undefined,
			}
	const subtitle = [teamName, assetType?.name].filter(Boolean).join(', ')

	return (
		<div className="space-y-3 px-4 pt-3">
			<Button variant="ghost" size="xs" className="-ms-2 text-muted-foreground" onClick={onClose}>
				<ArrowLeft />
				{t('workspace.assetSheet.back')}
			</Button>
			<div className="flex items-center gap-3">
				<span {...tile}>
					<TypeIcon className="size-5" aria-hidden />
				</span>
				<div className="min-w-0 flex-1">
					<h2
						ref={titleRef}
						tabIndex={-1}
						className="truncate text-base font-semibold outline-none"
					>
						{row.name}
					</h2>
					{subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
				</div>
				<StatusPill
					rowProps={rowProps}
					editable={withActions && canManage && !isReadOnlyViewer && !editRefused}
				/>
			</div>
			{withActions && (
				<div className="flex items-center gap-2">
					{onSendToPoi && (
						<Button variant="outline" className="flex-1" onClick={onSendToPoi}>
							<MapPin />
							{t('workspace.assetSheet.send')}
						</Button>
					)}
					{onMessage && (
						<Button variant="outline" className="flex-1" onClick={onMessage}>
							<MessageSquare />
							{t('workspace.messages.action')}
							{unreadMessages ? (
								<span
									className="ms-1 rounded-full bg-foreground px-1.5 text-xs text-background"
									aria-label={t('workspace.assetSheet.unread', { count: unreadMessages })}
								>
									{unreadMessages}
								</span>
							) : null}
						</Button>
					)}
					<AssetRowActions {...rowProps} variant="sheet" />
				</div>
			)}
		</div>
	)
}
