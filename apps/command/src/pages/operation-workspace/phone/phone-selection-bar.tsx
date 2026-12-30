import { ChevronDown, Ellipsis, Focus, MapPin, NavigationOff } from 'lucide-react'
import { createContext, useContext } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

import type { MeasureEntries } from '../map-measure/measure-entries'
import type { SelectionBarActionsProps } from '../selection-bar-actions'
import { SelectionMeasureItems } from '../selection-bar-measure'
import { MoreMenuItems } from '../selection-bar-more-items'
import { StatusMenuContent, useStatusChoice } from '../selection-bar-status'
import { WorkspaceSelectionActions } from '../selection-bar-workspace'
import type { OperationWorkspaceValue } from '../workspace-context'
import { PhoneTabBar } from './phone-tab-bar'

/** The phone's bottom bar: the tabs, or the selection's bar while selecting. */
export function PhoneBottomBar({ ws }: { ws: OperationWorkspaceValue }) {
	if (ws.phoneSelection.selecting) return <PhoneSelectionBar ws={ws} />
	const name = ws.operation?.name ?? ''
	const closeMeasure = () => ws.phoneSheet.setMeasureOpen(false)
	return <PhoneTabBar operationId={ws.operationId} operationName={name} onTab={closeMeasure} />
}

// The bar of the selection mode, in place of the tab bar: the count, then
// « Envoyer vers un POI », « Statut » and the other grouped actions under « ⋯ ». Same calls
// as the desktop's bar (selection-bar-workspace.tsx), each Moyen in turn. « Mesurer » and
// « Zone d'accès » come first in « ⋯ », and leave the mode: the measure keeps the Moyens.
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
				<BarWorkspace.Provider value={ws}>
					<WorkspaceSelectionActions
						ws={ws}
						selectedAssetIds={ids}
						Actions={PhoneSelectionActions}
					/>
				</BarWorkspace.Provider>
			</div>
		</div>
	)
}

const BAR_BUTTON = 'h-11'

// The bar sits outside the workspace's provider: its « ⋯ » reads the workspace from here.
const BarWorkspace = createContext<OperationWorkspaceValue | null>(null)

/** « Mesurer » and « Zone d'accès » of the selection, each leaving the selection mode. */
export function PhoneSelectionMeasureItems({ ws }: { ws: OperationWorkspaceValue }) {
	const entries = ws.phoneSheet.measureEntries.current
	if (!entries?.available) return null
	const leaving =
		(run: (ids: string[]) => void) =>
		(ids: string[]): void => {
			run(ids)
			ws.phoneSelection.finish()
		}
	const measure: MeasureEntries = {
		...entries,
		betweenAmong: leaving(entries.betweenAmong),
		accessOf: leaving(entries.accessOf),
	}
	return <SelectionMeasureItems measure={measure} assetIds={[...ws.selectedAssetIds]} />
}

function PhoneSelectionActions(props: SelectionBarActionsProps) {
	const { t } = useTranslation()
	const ws = useContext(BarWorkspace)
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
					{ws && <PhoneSelectionMeasureItems ws={ws} />}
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
