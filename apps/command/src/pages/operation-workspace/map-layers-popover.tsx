import { Layers } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

import { LayersCountBadge, useShownLayerCount } from './map-layers-count'
import { MapLayersTreeSection } from './map-layers-tree-section'
import { useOptionalOperationWorkspace } from './workspace-context'

const TRIGGER_CLASS =
	// Design: réglages sits at left:16px (top-4 left-4), Calques at left:60px,
	// 16px + this button's own 36px (size-9) + an 8px gap.
	'absolute top-4 left-[60px] z-40 flex size-9 items-center justify-center rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 hover:bg-accent'

// The map's « Calques » button, beside Réglages. In the
// Calques tab it opens and closes the panel; from any other tab it opens a
// floating window with the same tree. Badge: Calques and Sources shown on this
// map. The public space has no workspace and no tree to manage, so no button.
export function MapLayersPopover({ operationId }: { operationId: string }) {
	const { t } = useTranslation()
	const workspace = useOptionalOperationWorkspace()
	const shownCount = useShownLayerCount(operationId)
	if (!workspace) return null
	const { layerWorkspace } = workspace

	const content = (
		<>
			<Layers className="size-4" />
			<LayersCountBadge count={shownCount} />
		</>
	)

	if (layerWorkspace.calquesTabOpen) {
		return (
			<button
				type="button"
				aria-label={t('workspace.map.layers.trigger')}
				aria-pressed={!layerWorkspace.calquesPanelCollapsed}
				data-testid="map-layers-trigger"
				className={TRIGGER_CLASS}
				onClick={() => layerWorkspace.setCalquesPanelCollapsed((current) => !current)}
			>
				{content}
			</button>
		)
	}

	return (
		<Popover>
			<PopoverTrigger asChild>
				<button
					type="button"
					aria-label={t('workspace.map.layers.trigger')}
					data-testid="map-layers-trigger"
					className={TRIGGER_CLASS}
				>
					{content}
				</button>
			</PopoverTrigger>
			<PopoverContent align="start" className="flex w-72 flex-col gap-3">
				<MapLayersTreeSection operationId={operationId} />
			</PopoverContent>
		</Popover>
	)
}
