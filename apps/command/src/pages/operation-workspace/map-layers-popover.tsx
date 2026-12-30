import { Layers } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

import { LayersCountBadge, useShownLayerCount } from './map-layers-count'
import { MapLayersTreeSection } from './map-layers-tree-section'
import { useOptionalOperationWorkspace } from './workspace-context'

// After « Affichage de la carte » at 16px: 16px + its 36px + an 8px gap.
const TRIGGER_CLASS =
	'absolute top-4 left-[60px] z-40 flex size-9 items-center justify-center rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 hover:bg-accent'

// The map's « Calques » button. In the Calques tab it opens and closes the panel; from any
// other tab a floating window with the same tree, which `onOpen` tells « Affichage de la
// carte » to make way for. Badge: Calques and Sources shown on this map. The public space
// has no workspace and no tree to manage, so no button.
export function MapLayersPopover(props: { operationId: string; onOpen?: () => void }) {
	const { operationId, onOpen } = props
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
		<Popover onOpenChange={(open) => open && onOpen?.()}>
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
