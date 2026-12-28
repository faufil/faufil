import { SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

import { MapSettingsContent, type MapSettingsControlProps } from './map-settings-content'

// The map's "Réglages" button and its popover, on the desktop.
export function MapSettingsPopover(props: MapSettingsControlProps) {
	const { t } = useTranslation()

	return (
		<Popover>
			<PopoverTrigger asChild>
				<button
					type="button"
					aria-label={t('workspace.map.settings')}
					data-testid="map-settings-trigger"
					className="absolute top-4 left-4 z-40 flex size-9 items-center justify-center rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 hover:bg-accent"
				>
					<SlidersHorizontal className="size-4" />
				</button>
			</PopoverTrigger>
			<PopoverContent align="start" className="flex w-64 flex-col gap-3">
				<MapSettingsContent {...props} />
			</PopoverContent>
		</Popover>
	)
}
