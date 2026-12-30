import { SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { BasemapSection } from './basemap-section'
import { OnMapSection, TrailSection } from './map-display-sections'
import type { MapSettingsProps } from './map-settings-props'
import { useMapDisplayReset } from './use-map-display-reset'

const P = 'workspace.map.display'

// « Affichage de la carte » on the desktop: the place, width and look of « Mesurer »'s panel. It
// stays open while the map is moved or clicked, to judge a change on the map, and closes with its
// button, its cross or Escape. Not the 3D view: it has its own button on the map.
export function MapDisplayControl({
	open,
	onToggle,
	onClose,
	settings,
}: {
	open: boolean
	onToggle: () => void
	onClose: () => void
	settings: MapSettingsProps
}) {
	const { t } = useTranslation()
	const panelId = useId()
	return (
		<>
			<button
				type="button"
				aria-label={t(`${P}.title`)}
				title={t(`${P}.title`)}
				aria-expanded={open}
				aria-controls={open ? panelId : undefined}
				data-testid="map-settings-trigger"
				onClick={onToggle}
				className={cn(
					'absolute top-4 left-4 z-40 flex size-9 items-center justify-center rounded-lg shadow-md ring-1 ring-foreground/10',
					open
						? 'bg-primary text-primary-foreground'
						: 'bg-popover text-popover-foreground hover:bg-accent',
				)}
			>
				<SlidersHorizontal className="size-4" />
			</button>
			{open && <MapDisplayPanel id={panelId} settings={settings} onClose={onClose} />}
		</>
	)
}

function MapDisplayPanel({
	id,
	settings,
	onClose,
}: {
	id: string
	settings: MapSettingsProps
	onClose: () => void
}) {
	const { t } = useTranslation()
	const { changed, reset } = useMapDisplayReset(settings)
	useCloseOnEscape(onClose)
	return (
		<section
			id={id}
			aria-label={t(`${P}.title`)}
			data-testid="map-display-panel"
			className="absolute top-[62px] left-4 z-40 flex max-h-[calc(100%-78px)] w-[316px] flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-xl bg-popover pt-2 pr-3.5 pb-3.5 pl-4 text-popover-foreground shadow-md ring-1 ring-foreground/10"
		>
			<div className="flex items-center gap-2">
				<h2 className="flex-1 font-heading text-[15px] font-semibold">{t(`${P}.title`)}</h2>
				{changed && (
					<button
						type="button"
						data-testid="map-display-reset"
						onClick={reset}
						className="h-8 rounded-lg px-2 text-sm text-primary hover:bg-accent"
					>
						{t(`${P}.reset`)}
					</button>
				)}
				<button
					type="button"
					aria-label={t(`${P}.close`)}
					data-testid="map-display-close"
					onClick={onClose}
					className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
				>
					<X className="size-[18px]" />
				</button>
			</div>
			<BasemapSection {...settings} />
			<OnMapSection {...settings} />
			<TrailSection {...settings} />
		</section>
	)
}

// Escape closes the panel, wherever the focus is, unless it closes a "?" bubble first.
function useCloseOnEscape(onClose: () => void) {
	useEffect(() => {
		function onKeyDown(event: KeyboardEvent) {
			if (event.key !== 'Escape' || event.defaultPrevented) return
			const target = event.target
			if (target instanceof Element && target.closest('[data-radix-popper-content-wrapper]')) return
			onClose()
		}
		document.addEventListener('keydown', onKeyDown)
		return () => document.removeEventListener('keydown', onKeyDown)
	}, [onClose])
}
