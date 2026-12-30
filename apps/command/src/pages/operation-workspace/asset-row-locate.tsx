import { Crosshair } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'

import type { AssetRowItemProps } from './asset-row-item'

export interface LocateAction {
	label: 'workspace.equipes.locate' | 'workspace.equipes.placeOnMap'
	run: () => void
}

// "Localiser" (a read) once placed, "Placer sur la carte" (a write) before; an Observateur, a
// closed Operation or an Éditeur on another Organisation's Moyen keeps only the former.
function locateAction({ asset, presentation, handlers }: AssetRowItemProps): LocateAction | null {
	if (asset.position) return { label: 'workspace.equipes.locate', run: handlers.onViewOnMap }
	const { onPlaceOnMap } = handlers
	if (presentation.isReadOnlyViewer || presentation.editRefused || !onPlaceOnMap) return null
	return { label: 'workspace.equipes.placeOnMap', run: onPlaceOnMap }
}

// What a Moyen's actions show. « Voir la fiche » opens the menu to every role, alone when nothing
// else is allowed. Without hover (`touch`), Localiser goes into the menu when there is one.
export function actionsLayout(
	props: AssetRowItemProps & { variant?: 'row' | 'sheet'; touch?: boolean },
) {
	const { canManage, isReadOnlyViewer } = props.presentation
	const hasEntries = canManage || !!props.handlers.onMessage
	const hasMenu =
		!!props.handlers.onOpenSheet ||
		(!isReadOnlyViewer && (props.variant ?? 'row') === 'row') ||
		hasEntries
	const locate = locateAction(props)
	const inMenu = !!props.touch && hasMenu
	return {
		hasMenu,
		hasEntries: hasEntries || !!props.handlers.onOpenSheet,
		locateButton: inMenu ? null : locate,
		locateInMenu: inMenu ? locate : null,
	}
}

// On a screen without hover, Localiser leads the « … » menu instead of sitting next to it.
export function LocateMenuItem({
	locate,
	separator,
}: { locate: LocateAction; separator: boolean }) {
	const { t } = useTranslation()
	return (
		<>
			<DropdownMenuItem onSelect={locate.run} className="whitespace-nowrap">
				<Crosshair />
				{t(locate.label)}
			</DropdownMenuItem>
			{separator && <DropdownMenuSeparator />}
		</>
	)
}
