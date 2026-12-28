import { MapPin } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useCompactLayout } from '@/lib/use-compact-layout'

import { ClearSelectionButton } from './selection-bar-actions'
import { WorkspaceSelectionActions } from './selection-bar-workspace'
import { useOptionalOperationWorkspace } from './workspace-context'

// And §12 — the floating bar at the bottom of the map while
// Moyens are selected: count, « Envoyer vers un POI », the grouped actions, the cross.
// `onSendToPoi` is null for whoever cannot send (Observateur, public link): no bar then.
export function SelectionBar({
	selectedAssetIds,
	onClearSelection,
	onSendToPoi,
}: {
	selectedAssetIds: Set<string>
	onClearSelection: () => void
	onSendToPoi?: ((assetIds: string[]) => void) | null
}) {
	const { t } = useTranslation()
	const ws = useOptionalOperationWorkspace()
	const hasSelection = selectedAssetIds.size > 0
	const phone = useCompactLayout() // A phone has its own bar, in place of the tabs

	// Escape empties the selection. Left alone when something else already consumed the
	// key (an open dialog or menu) or when the user is typing in a field.
	useEffect(() => {
		if (!hasSelection) return
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || event.defaultPrevented) return
			const target = event.target
			if (
				target instanceof HTMLElement &&
				// A checked box of the list keeps focus: it is not a field being typed in.
				target.closest('input:not([type="checkbox"]), textarea, [role$="dialog"], [role="menu"]')
			)
				return
			onClearSelection()
		}
		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [hasSelection, onClearSelection])

	if (!hasSelection || !onSendToPoi || phone) return null
	return (
		<div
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
					onClick={() => onSendToPoi([...selectedAssetIds])}
				>
					<MapPin className="size-3.5" />
					{t('workspace.equipes.sendToPoi')}
				</TooltipTrigger>
				<TooltipContent>{t('workspace.equipes.sendToPoiAltHint')}</TooltipContent>
			</Tooltip>
			{ws && <WorkspaceSelectionActions ws={ws} selectedAssetIds={selectedAssetIds} />}
			<ClearSelectionButton onClear={onClearSelection} />
		</div>
	)
}
