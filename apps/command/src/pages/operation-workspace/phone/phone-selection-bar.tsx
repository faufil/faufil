import { ChevronDown, Ellipsis, Focus, MapPin, NavigationOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { SelectionBarActionsProps } from '../selection-bar-actions'
import { MoreMenuItems } from '../selection-bar-more-items'
import { StatusMenuContent, useStatusChoice } from '../selection-bar-status'
import { WorkspaceSelectionActions } from '../selection-bar-workspace'
import type { OperationWorkspaceValue } from '../workspace-context'
import { PhoneTabBar } from './phone-tab-bar'

/** The phone's bottom bar: the tabs, or the selection's bar while selecting. */
export function PhoneBottomBar({ ws }: { ws: OperationWorkspaceValue }) {
	if (ws.phoneSelection.selecting) return <PhoneSelectionBar ws={ws} />
	const name = ws.operation?.name ?? ''
	return <PhoneTabBar operationId={ws.operationId} operationName={name} />
}

// The bar of the selection mode, in place of the tab bar: the count, then
// « Envoyer vers un POI », « Statut » and the other grouped actions under « ⋯ ». Same calls
// as the desktop's bar (selection-bar-workspace.tsx), each Moyen in turn.
export function PhoneSelectionBar({ ws }: { ws: OperationWorkspaceValue }) {
	const { t } = useTranslation()
	const ids = ws.selectedAssetIds
	return (
		<div
			data-testid="phone-selection-bar"
			className="flex shrink-0 flex-col gap-2 border-t bg-card px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
		>
			<p className="text-sm font-semibold">
				{t('workspace.equipes.selected', { count: ids.size })}
			</p>
			<div className="flex items-center gap-2">
				<Button
					className="h-11 flex-1"
					disabled={ids.size === 0}
					onClick={() => ws.setAssigningPoiToAssetIds([...ids])}
				>
					<MapPin />
					{t('workspace.equipes.sendToPoi')}
				</Button>
				<WorkspaceSelectionActions ws={ws} selectedAssetIds={ids} Actions={PhoneSelectionActions} />
			</div>
		</div>
	)
}

const BAR_BUTTON = 'h-11'

function PhoneSelectionActions(props: SelectionBarActionsProps) {
	const { t } = useTranslation()
	const status = useStatusChoice(props)
	const none = props.count === 0
	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild disabled={none}>
					<Button variant="outline" className={BAR_BUTTON}>
						{t('workspace.equipes.status')}
						<ChevronDown />
					</Button>
				</DropdownMenuTrigger>
				<StatusMenuContent statuses={props.statuses} onChoose={status.choose} />
			</DropdownMenu>
			<DropdownMenu>
				<DropdownMenuTrigger asChild disabled={none}>
					<Button
						variant="outline"
						size="icon"
						className="size-11"
						aria-label={t('workspace.equipes.groupActions.more')}
					>
						<Ellipsis />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent side="top" align="end" className="w-auto whitespace-nowrap">
					<DropdownMenuItem disabled={props.recallCount === 0} onSelect={props.onRecall}>
						<NavigationOff />
						{t('workspace.equipes.recallDestination')}
					</DropdownMenuItem>
					<DropdownMenuItem disabled={!props.onFrame} onSelect={() => props.onFrame?.()}>
						<Focus />
						{t('workspace.equipes.groupActions.frame')}
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<MoreMenuItems {...props} />
				</DropdownMenuContent>
			</DropdownMenu>
			{status.dialog}
		</>
	)
}
