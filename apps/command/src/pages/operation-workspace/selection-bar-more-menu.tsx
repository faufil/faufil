import { Ellipsis } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { SelectionBarActionsProps } from './selection-bar-actions'
import { MoreMenuItems } from './selection-bar-more-items'

export const BAR_BUTTON =
	'flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 font-medium hover:bg-accent disabled:pointer-events-none disabled:opacity-50'

// « ⋯ »: « Déplacer vers une Équipe », « Nouveau routage avec ces moyens », then
// « Message à chacun » under a separator (16-actions-groupees.png).
export function MoreMenu(props: SelectionBarActionsProps) {
	const { t } = useTranslation()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				className={BAR_BUTTON}
				data-testid="selection-bar-more"
				aria-label={t('workspace.equipes.groupActions.more')}
			>
				<Ellipsis className="size-4" />
			</DropdownMenuTrigger>
			<DropdownMenuContent side="top" align="end" className="w-auto whitespace-nowrap">
				<MoreMenuItems {...props} />
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
