import { Crosshair, MoreHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { AssetRowItemProps } from './asset-row-item'
import { AssetRowMenuItems } from './asset-row-menu-items'
import { useAssignPersonFromMenu } from './assign-person-controls'

// Localiser and « … » of a Moyen, shared by its card, its compact row and the
// header of its sheet (`variant="sheet"`). Neither selects the row they sit on.
export function AssetRowActions(props: AssetRowItemProps & { variant?: 'row' | 'sheet' }) {
	const { asset, presentation, handlers, variant = 'row' } = props
	const { t } = useTranslation()
	const { row, position } = asset
	const { canManage, isReadOnlyViewer, editRefused } = presentation
	const { onViewOnMap, onPlaceOnMap, onOpenSheet } = handlers
	const assign = useAssignPersonFromMenu(handlers.assignPerson)
	const sheet = variant === 'sheet'
	const look = { variant: sheet ? 'outline' : 'ghost', size: sheet ? 'icon' : 'icon-xs' } as const
	// « Voir la fiche » opens the menu to every role, alone when nothing else is allowed.
	const hasEntries = canManage || !!handlers.onMessage

	return (
		<>
			{/* "Localiser" (a read) once placed, "Placer sur la carte"
			   (a write) before; an Observateur, a closed Operation or an Éditeur on another
			   Organisation's Moyen keeps only the former. */}
			{(position || (!(isReadOnlyViewer || editRefused) && onPlaceOnMap)) && (
				<Button
					{...look}
					aria-label={position ? t('workspace.equipes.locate') : t('workspace.equipes.placeOnMap')}
					onClick={(event) => {
						event.stopPropagation()
						if (position) onViewOnMap()
						else onPlaceOnMap?.()
					}}
				>
					<Crosshair />
				</Button>
			)}
			{(onOpenSheet || (!isReadOnlyViewer && variant === 'row') || hasEntries) && (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							ref={assign.anchorRef}
							{...look}
							aria-label={t('workspace.equipes.assetRowMenu', { name: row.name })}
							disabled={!onOpenSheet && !hasEntries}
							onClick={(event) => event.stopPropagation()}
						>
							<MoreHorizontal />
						</Button>
					</DropdownMenuTrigger>
					{/* `min-w-56`: the trigger-wide default is too narrow for
					   "Positions enregistrées" or "Annuler la destination" on one line. */}
					<DropdownMenuContent
						align="end"
						className="min-w-56"
						// Portalled, but React bubbles its clicks to the row, which would select it.
						onClick={(event) => event.stopPropagation()}
						onCloseAutoFocus={assign.onMenuCloseAutoFocus}
					>
						<AssetRowMenuItems {...props} assignMenuItem={assign.menuItem} />
					</DropdownMenuContent>
				</DropdownMenu>
			)}
			{assign.picker}
		</>
	)
}
