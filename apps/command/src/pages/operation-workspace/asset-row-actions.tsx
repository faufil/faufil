import { Crosshair, MoreHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { AssetRowItemProps } from './asset-row-item'
import { LocateMenuItem, actionsLayout } from './asset-row-locate'
import { AssetRowMenuItems } from './asset-row-menu-items'
import { useAssignPersonFromMenu } from './assign-person-controls'

// Localiser and « … » of a Moyen, shared by its card, its compact row and the header of its
// sheet (`variant="sheet"`). Neither selects the row they sit on. `touch`: no hover, so
// Localiser leads the menu.
export function AssetRowActions(
	props: AssetRowItemProps & { variant?: 'row' | 'sheet'; touch?: boolean },
) {
	const { asset, handlers, variant = 'row' } = props
	const { t } = useTranslation()
	const assign = useAssignPersonFromMenu(handlers.assignPerson)
	const sheet = variant === 'sheet'
	const look = { variant: sheet ? 'outline' : 'ghost', size: sheet ? 'icon' : 'icon-xs' } as const
	const { hasMenu, hasEntries, locateButton, locateInMenu } = actionsLayout(props)

	return (
		<>
			{locateButton && (
				<Button
					{...look}
					aria-label={t(locateButton.label)}
					onClick={(event) => {
						event.stopPropagation()
						locateButton.run()
					}}
				>
					<Crosshair />
				</Button>
			)}
			{hasMenu && (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							ref={assign.anchorRef}
							{...look}
							aria-label={t('workspace.equipes.assetRowMenu', { name: asset.row.name })}
							disabled={!hasEntries && !locateInMenu}
							className="data-[state=open]:bg-accent"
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
						{locateInMenu && <LocateMenuItem locate={locateInMenu} separator={hasEntries} />}
						<AssetRowMenuItems {...props} assignMenuItem={assign.menuItem} />
					</DropdownMenuContent>
				</DropdownMenu>
			)}
			{assign.picker}
		</>
	)
}
