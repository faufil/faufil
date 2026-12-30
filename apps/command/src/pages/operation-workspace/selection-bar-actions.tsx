import { XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import { type BarFolds, FoldedItems, InlineActions } from './selection-bar-folds'
import { MoreMenu } from './selection-bar-more-menu'
import { useStatusChoice } from './selection-bar-status'

export interface SelectionBarActionsProps {
	count: number
	statuses: { id: string; label: string; color: string; code: string | null }[]
	// « Hors service » asks first when one of the Moyens has a Tournée.
	outOfServiceNeedsConfirm: boolean
	onSetStatus: (statusId: string) => void
	// How many of the selected Moyens have an active destination.
	recallCount: number
	onRecall: () => void
	onFrame: (() => void) | null // Null when none of them has a position
	// Null for whoever cannot move a Moyen between Teams (Admin and Éditeur only).
	teams: { id: string; name: string }[] | null
	onMoveToTeam: (teamId: string | null) => void
	onNewRouting: (() => void) | null // Null for whoever cannot open « Nouveau routage »
	// « Message à chacun »: greyed when the caller can write to none of them.
	messageCount: number
	onMessage: () => void
	folds?: BarFolds // What has no room in the bar, « Mesurer » and « Zone d'accès » first
}

// The grouped actions of the selection bar, between « Envoyer
// vers un POI » and the cross.
export function SelectionBarActions(props: SelectionBarActionsProps) {
	const status = useStatusChoice(props)
	const folded = props.folds?.folded ?? 0
	return (
		<>
			<InlineActions props={props} onChooseStatus={status.choose} />
			<MoreMenu
				{...props}
				folds={{ folded, items: <FoldedItems props={props} onChooseStatus={status.choose} /> }}
			/>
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
