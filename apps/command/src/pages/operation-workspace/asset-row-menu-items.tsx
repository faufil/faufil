import {
	Crosshair,
	Footprints,
	History,
	MapPin,
	MessageSquare,
	PanelLeft,
	Pencil,
	RouteOff,
	Trash2,
	UserMinus,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'

import type { AssetRowItemProps } from './asset-row-item'
import { AssetRowStatusMenu } from './asset-row-status-menu'

// The entries of a Moyen's « … » menu, shared by its card, its compact row and its
// sheet, which opens first for every role. A viewer who cannot manage keeps only
// « Message », when the Moyen's fil is open to them. `editRefused`: the server
// refuses an edit of this Moyen (an Éditeur on another Organisation's), so only the
// Operation-wide gestures stay: Message, Dépêche, Sortie en solo, recorded positions.
export function AssetRowMenuItems({
	asset,
	presentation,
	handlers,
	assignMenuItem,
}: AssetRowItemProps & { assignMenuItem: ReactNode }) {
	const { t } = useTranslation()
	const { row, statuses, soloOuting } = asset
	const editable = !presentation.editRefused
	const { onMessage, onOpenSheet, onStartSoloOuting, onEndSoloOuting } = handlers
	const item = (onSelect: () => void, icon: ReactNode, label: string) => (
		<DropdownMenuItem onSelect={onSelect} className="whitespace-nowrap">
			{icon}
			{label}
		</DropdownMenuItem>
	)
	const message = onMessage && item(onMessage, <MessageSquare />, t('workspace.messages.action'))
	const sheet = onOpenSheet && (
		<>
			{item(onOpenSheet, <PanelLeft />, t('workspace.assetSheet.open'))}
			{(presentation.canManage || message) && <DropdownMenuSeparator />}
		</>
	)
	if (!presentation.canManage)
		return (
			<>
				{sheet}
				{message}
			</>
		)

	return (
		<>
			{sheet}
			{editable && item(handlers.onEdit, <Pencil />, t('common.edit'))}
			{message}
			{editable && (
				<AssetRowStatusMenu
					statuses={statuses}
					currentStatusId={row.statusId}
					onChangeStatus={handlers.onChangeStatus}
				/>
			)}
			{editable &&
				row.teamId &&
				item(handlers.onRemoveFromTeam, <UserMinus />, t('workspace.equipes.removeFromTeam'))}
			{handlers.onSendToPoi &&
				item(handlers.onSendToPoi, <MapPin />, t('workspace.equipes.sendToPoi'))}
			{editable && assignMenuItem}
			{handlers.onRecallDestination &&
				item(handlers.onRecallDestination, <RouteOff />, t('workspace.equipes.recallDestination'))}
			{soloOuting &&
				onEndSoloOuting &&
				item(onEndSoloOuting, <Footprints />, t('workspace.soloOuting.endMenu'))}
			{!soloOuting &&
				onStartSoloOuting &&
				item(onStartSoloOuting, <Footprints />, t('workspace.soloOuting.startMenu'))}
			<DropdownMenuSeparator />
			{editable &&
				handlers.onPlaceByCoordinates &&
				item(
					handlers.onPlaceByCoordinates,
					<Crosshair />,
					t('workspace.equipes.placeByCoordinates'),
				)}
			{item(
				handlers.onViewDebugPositions,
				<History />,
				t('workspace.equipes.debugPositions.menuLabel'),
			)}
			{editable && (
				<>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						variant="destructive"
						onSelect={handlers.onDelete}
						className="whitespace-nowrap"
					>
						<Trash2 />
						{t('common.delete')}
					</DropdownMenuItem>
				</>
			)}
		</>
	)
}
