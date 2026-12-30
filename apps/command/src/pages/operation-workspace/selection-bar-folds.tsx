import { ChevronDown, Focus, NavigationOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
	DropdownMenu,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { SelectionBarActionsProps } from './selection-bar-actions'
import { BAR_BUTTON } from './selection-bar-more-menu'
import { StatusMenuContent } from './selection-bar-status'

// What the selection bar had no room for (useBarFit): how many groups left it, and the
// entries « ⋯ » shows first for them.
export type BarFolds = { folded: number; items: ReactNode }

type Status = SelectionBarActionsProps['statuses'][number]
type Props = { props: SelectionBarActionsProps; onChooseStatus: (status: Status) => void }

// « Statut », « Annuler la destination » and « Cadrer », while the bar has room for them.
export function InlineActions({ props, onChooseStatus }: Props) {
	const { t } = useTranslation()
	const folded = props.folds?.folded ?? 0
	return (
		<>
			{folded < 3 && (
				<DropdownMenu>
					<DropdownMenuTrigger
						className={BAR_BUTTON}
						data-bar-fit="status"
						data-testid="selection-bar-status"
					>
						{t('workspace.equipes.status')}
						<ChevronDown className="size-3.5" />
					</DropdownMenuTrigger>
					<StatusMenuContent statuses={props.statuses} onChoose={onChooseStatus} />
				</DropdownMenu>
			)}
			{folded < 2 && (
				<>
					<button
						type="button"
						data-bar-fit="locate"
						data-testid="selection-bar-recall"
						className={BAR_BUTTON}
						disabled={props.recallCount === 0}
						onClick={props.onRecall}
					>
						<NavigationOff className="size-3.5" />
						{t('workspace.equipes.recallDestination')}
						<span className="rounded bg-muted px-1.5 text-xs tabular-nums">
							{props.recallCount}
						</span>
					</button>
					<button
						type="button"
						data-bar-fit="locate"
						data-testid="selection-bar-frame"
						className={BAR_BUTTON}
						disabled={!props.onFrame}
						onClick={() => props.onFrame?.()}
					>
						<Focus className="size-3.5" />
						{t('workspace.equipes.groupActions.frame')}
					</button>
				</>
			)}
		</>
	)
}

// The same at the top of « ⋯ », in the order they left the bar.
export function FoldedItems({ props, onChooseStatus }: Props) {
	const { t } = useTranslation()
	const folded = props.folds?.folded ?? 0
	return (
		<>
			{props.folds?.items}
			{folded >= 3 && (
				<DropdownMenuSub>
					<DropdownMenuSubTrigger data-testid="selection-bar-status">
						{t('workspace.equipes.status')}
					</DropdownMenuSubTrigger>
					<DropdownMenuSubContent className="whitespace-nowrap">
						{props.statuses.map((status) => (
							<DropdownMenuItem key={status.id} onSelect={() => onChooseStatus(status)}>
								<span className="size-2 rounded-full" style={{ backgroundColor: status.color }} />
								{status.label}
							</DropdownMenuItem>
						))}
					</DropdownMenuSubContent>
				</DropdownMenuSub>
			)}
			{folded >= 2 && (
				<>
					<DropdownMenuItem
						data-testid="selection-bar-recall"
						disabled={props.recallCount === 0}
						onSelect={props.onRecall}
					>
						<NavigationOff />
						{t('workspace.equipes.recallDestination')}
					</DropdownMenuItem>
					<DropdownMenuItem
						data-testid="selection-bar-frame"
						disabled={!props.onFrame}
						onSelect={() => props.onFrame?.()}
					>
						<Focus />
						{t('workspace.equipes.groupActions.frame')}
					</DropdownMenuItem>
					<DropdownMenuSeparator />
				</>
			)}
		</>
	)
}
