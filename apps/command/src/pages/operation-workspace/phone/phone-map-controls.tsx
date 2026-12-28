import { Layers, LocateFixed, SlidersHorizontal, X } from 'lucide-react'
import { type ReactNode, type RefObject, useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'
import { toast } from 'sonner'

import { cn } from '@/lib/utils'

import { LayersCountBadge, useShownLayerCount } from '../map-layers-count'
import { MapLayersTreeSection } from '../map-layers-tree-section'
import { MapSettingsContent, type MapSettingsControlProps } from '../map-settings-content'
import { useEscapeToDismiss } from '../use-escape-to-dismiss'
import { persistPhoneShowPoiLabels } from './use-layout-map-display-preferences'

// On a phone, three round buttons on the right of the map, just above the
// panel: the map's settings, the Calques shown, and one's own position. No + and − : the map
// zooms with two fingers. Settings and Calques open in a panel from the bottom, not a popover.

const BUTTON_CLASS =
	'relative flex size-12 items-center justify-center rounded-2xl bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 active:bg-accent focus-visible:outline-2 focus-visible:outline-ring'
// Above the panel, by the same gap as from the screen's edge.
const GAP_PX = 12

type Panel = 'settings' | 'layers' | null

export function PhoneMapControls({
	mapRef,
	bottomInset,
	operationId,
	settings,
}: {
	mapRef: RefObject<MapRef | null>
	bottomInset: number
	operationId: string
	settings: MapSettingsControlProps
}) {
	const { t } = useTranslation()
	const [panel, setPanel] = useState<Panel>(null)
	const close = useCallback(() => setPanel(null), [])
	const shownCount = useShownLayerCount(operationId)
	const locate = useLocateMe(mapRef)

	return (
		<>
			<div
				data-testid="phone-map-controls"
				className="absolute right-3 z-10 flex flex-col gap-3"
				style={{ bottom: bottomInset + GAP_PX }}
			>
				<button
					type="button"
					aria-label={t('workspace.map.settings')}
					className={BUTTON_CLASS}
					onClick={() => setPanel('settings')}
				>
					<SlidersHorizontal className="size-5" aria-hidden="true" />
				</button>
				<button
					type="button"
					aria-label={t('workspace.map.layers.trigger')}
					className={BUTTON_CLASS}
					onClick={() => setPanel('layers')}
				>
					<Layers className="size-5" aria-hidden="true" />
					<LayersCountBadge count={shownCount} />
				</button>
				<button
					type="button"
					aria-label={t('workspace.phone.map.locate')}
					aria-busy={locate.busy}
					className={cn(BUTTON_CLASS, locate.busy && 'animate-pulse')}
					onClick={locate.run}
				>
					<LocateFixed className="size-5" aria-hidden="true" />
				</button>
			</div>
			{panel === 'settings' && (
				<PhoneMapPanel title={t('workspace.map.settings')} onClose={close}>
					<MapSettingsContent {...settings} persistPoiLabels={persistPhoneShowPoiLabels} />
				</PhoneMapPanel>
			)}
			{panel === 'layers' && (
				<PhoneMapPanel title={t('workspace.map.layers.trigger')} onClose={close}>
					<MapLayersTreeSection operationId={operationId} />
				</PhoneMapPanel>
			)}
		</>
	)
}

/** The panel rising from the bottom, over the tab's own. A touch above it closes it. */
function PhoneMapPanel({
	title,
	onClose,
	children,
}: {
	title: string
	onClose: () => void
	children: ReactNode
}) {
	const { t } = useTranslation()
	useEscapeToDismiss(true, onClose)
	// In <body>: the map's box is its own stacking layer, under the sheet and the tab bar.
	return createPortal(
		<>
			<button
				type="button"
				aria-hidden="true"
				tabIndex={-1}
				className="fixed inset-0 z-40 cursor-default bg-black/20"
				onClick={onClose}
			/>
			<section
				aria-label={title}
				data-testid="phone-map-panel"
				className="fixed inset-x-0 bottom-0 z-50 flex max-h-[75dvh] flex-col rounded-t-xl bg-background pb-[env(safe-area-inset-bottom)] shadow-lg ring-1 ring-foreground/10"
			>
				<header className="flex shrink-0 items-center justify-between border-b py-1 pr-1 pl-4">
					<h2 className="font-heading font-semibold text-base">{title}</h2>
					<button
						type="button"
						aria-label={t('common.close')}
						className="flex size-11 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-ring"
						onClick={onClose}
					>
						<X className="size-5" aria-hidden="true" />
					</button>
				</header>
				<div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">{children}</div>
			</section>
		</>,
		document.body,
	)
}

// Centers the map on the phone, once the browser allows it. The position stays on the phone:
// nothing is kept, nothing goes to the server. A refusal says so and leaves the map as it was.
export function useLocateMe(mapRef: RefObject<MapRef | null>) {
	const { t } = useTranslation()
	const [busy, setBusy] = useState(false)
	const run = useCallback(() => {
		if (!('geolocation' in navigator)) {
			toast(t('workspace.phone.map.locateUnavailable'))
			return
		}
		setBusy(true)
		navigator.geolocation.getCurrentPosition(
			({ coords }) => {
				setBusy(false)
				const map = mapRef.current
				if (!map) return
				const zoom = Math.max(map.getZoom(), 14)
				map.flyTo({ center: [coords.longitude, coords.latitude], zoom })
			},
			(error) => {
				setBusy(false)
				const denied = error.code === error.PERMISSION_DENIED
				toast(
					t(denied ? 'workspace.phone.map.locateDenied' : 'workspace.phone.map.locateUnavailable'),
				)
			},
			{ enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
		)
	}, [mapRef, t])
	return { busy, run }
}
