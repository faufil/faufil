import { MapPin } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useCompactLayout } from '@/lib/use-compact-layout'

import type { MeasureEntries } from './map-measure/measure-entries'
import { ClearSelectionButton } from './selection-bar-actions'
import { useBarFit, useEscapeClearsSelection } from './selection-bar-hooks'
import { SelectionMeasureButtons, SelectionMeasureItems } from './selection-bar-measure'
import { WorkspaceSelectionActions } from './selection-bar-workspace'
import { useOptionalOperationWorkspace } from './workspace-context'

// The floating bar at the bottom of the map while Moyens are selected: count, « Envoyer vers
// un POI », « Mesurer » and « Zone d'accès », the grouped actions, the cross.
// `onSendToPoi` is null for whoever cannot send (Observateur, public link): no bar then.
export function SelectionBar({
	selectedAssetIds,
	onClearSelection,
	onSendToPoi,
	measure,
}: {
	selectedAssetIds: Set<string>
	onClearSelection: () => void
	onSendToPoi?: ((assetIds: string[]) => void) | null
	measure?: MeasureEntries // « Mesurer » and « Zone d'accès », inline or in « ⋯ »
}) {
	const { t } = useTranslation()
	const ws = useOptionalOperationWorkspace()
	const hasSelection = selectedAssetIds.size > 0
	const phone = useCompactLayout() // A phone has its own bar, in place of the tabs
	useEscapeClearsSelection(hasSelection, onClearSelection)
	const bar = useRef<HTMLDivElement>(null)
	const folded = useBarFit(bar, hasSelection)
	const shown = measure?.available ? measure : undefined
	const ids = [...selectedAssetIds]
	const items = shown && folded > 0 && <SelectionMeasureItems measure={shown} assetIds={ids} />
	if (!hasSelection || !onSendToPoi || phone) return null
	return (
		<div
			ref={bar}
			data-testid="selection-bar"
			className="absolute bottom-4 left-1/2 z-40 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 flex-wrap items-center justify-center whitespace-nowrap gap-2 rounded-lg bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10"
		>
			<span className="mr-1 font-semibold">
				{t('workspace.equipes.selectionBar', { count: selectedAssetIds.size })}
			</span>
			<Tooltip>
				<TooltipTrigger
					data-testid="selection-bar-send"
					className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground hover:bg-primary/90"
					onClick={() => onSendToPoi(ids)}
				>
					<MapPin className="size-3.5" />
					{t('workspace.equipes.sendToPoi')}
				</TooltipTrigger>
				<TooltipContent>{t('workspace.equipes.sendToPoiAltHint')}</TooltipContent>
			</Tooltip>
			{shown && !folded && <SelectionMeasureButtons measure={shown} assetIds={ids} />}
			{ws && <WorkspaceSelectionActions {...{ ws, selectedAssetIds }} folds={{ folded, items }} />}
			<ClearSelectionButton onClear={onClearSelection} />
		</div>
	)
}
