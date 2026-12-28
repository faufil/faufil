import { ChevronDown, Focus, NavigationOff, XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import { BAR_BUTTON, MoreMenu } from './selection-bar-more-menu'
import { StatusMenuContent, useStatusChoice } from './selection-bar-status'

export interface SelectionBarActionsProps {
	count: number
	statuses: { id: string; label: string; color: string; code: string | null }[]
	// « Hors service » asks first when one of the Moyens has a Tournée.
	outOfServiceNeedsConfirm: boolean
	onSetStatus: (statusId: string) => void
	// How many of the selected Moyens have an active destination.
	recallCount: number
	onRecall: () => void
	// Null when none of them has a position.
	onFrame: (() => void) | null
	// Null for whoever cannot move a Moyen between Teams (Admin and Éditeur only).
	teams: { id: string; name: string }[] | null
	onMoveToTeam: (teamId: string | null) => void
	// Null for whoever cannot open « Nouveau routage ».
	onNewRouting: (() => void) | null
	// « Message à chacun »: greyed when the caller can write to none of them.
	messageCount: number
	onMessage: () => void
}

// The grouped actions of the selection bar, between « Envoyer
// vers un POI » and the cross.
export function SelectionBarActions(props: SelectionBarActionsProps) {
	const { t } = useTranslation()
	const status = useStatusChoice(props)
	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger className={BAR_BUTTON} data-testid="selection-bar-status">
					{t('workspace.equipes.status')}
					<ChevronDown className="size-3.5" />
				</DropdownMenuTrigger>
				<StatusMenuContent statuses={props.statuses} onChoose={status.choose} />
			</DropdownMenu>
			<button
				type="button"
				data-testid="selection-bar-recall"
				className={BAR_BUTTON}
				disabled={props.recallCount === 0}
				onClick={props.onRecall}
			>
				<NavigationOff className="size-3.5" />
				{t('workspace.equipes.recallDestination')}
				<span className="rounded bg-muted px-1.5 text-xs tabular-nums">{props.recallCount}</span>
			</button>
			<button
				type="button"
				data-testid="selection-bar-frame"
				className={BAR_BUTTON}
				disabled={!props.onFrame}
				onClick={() => props.onFrame?.()}
			>
				<Focus className="size-3.5" />
				{t('workspace.equipes.groupActions.frame')}
			</button>
			<MoreMenu {...props} />
			{status.dialog}
		</>
	)
}

// The separator, then the cross that empties the selection.
export function ClearSelectionButton({ onClear }: { onClear: () => void }) {
	const { t } = useTranslation()
	return (
		<>
			<span className="mx-1 h-6 w-px bg-border" />
			<Tooltip>
				<TooltipTrigger
					aria-label={t('workspace.equipes.groupActions.clear')}
					className="rounded-md p-1.5 hover:bg-accent"
					onClick={onClear}
				>
					<XIcon className="size-4" />
				</TooltipTrigger>
				<TooltipContent>{t('workspace.equipes.groupActions.clear')}</TooltipContent>
			</Tooltip>
		</>
	)
}
