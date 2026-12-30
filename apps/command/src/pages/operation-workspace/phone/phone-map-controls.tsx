import { Layers, LocateFixed, Ruler, SlidersHorizontal } from 'lucide-react'
import { type RefObject, useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MapRef } from 'react-map-gl/maplibre'
import { toast } from 'sonner'

import { cn } from '@/lib/utils'

import type { MapSettingsControlProps } from '../map-display/map-settings-props'
import { LayersCountBadge, useShownLayerCount } from '../map-layers-count'
import { MapLayersTreeSection } from '../map-layers-tree-section'
import { Phone3dButton } from './phone-3d-button'
import { PHONE_MAP_BUTTON_CLASS as BUTTON_CLASS } from './phone-map-button'
import { PhoneMapDisplay } from './phone-map-display'
import { PhoneMapPanel } from './phone-map-panel'

// On a phone, round buttons on the right of the map, just above the panel, from the top:
// « 3D », « Mesurer » when the map offers it, « Affichage de la carte », the Calques shown, and
// one's own position. No + and − : the map zooms with two fingers. « Affichage de la carte » and
// Calques open in a panel from the bottom, not a popover. During a measure they all go: its panel
// has its own cross. Short of height, the column wraps to the left from the bottom up, so no
// button goes under the compass or the top of the map.

// Above the panel, by the same gap as from the screen's edge; without a panel, above the
// attribution line too.
const GAP_PX = 12
const ATTRIBUTION_PX = 20

type Panel = 'settings' | 'layers' | null

export type MeasureButton = { available: boolean; active: boolean; toggle: () => void }

export function PhoneMapControls({
	mapRef,
	bottomInset,
	operationId,
	settings,
	measure,
}: {
	mapRef: RefObject<MapRef | null>
	bottomInset: number
	operationId: string
	settings: MapSettingsControlProps
	measure?: MeasureButton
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
				className={cn(
					'pointer-events-none absolute top-14 right-3 z-10 flex flex-col-reverse flex-wrap-reverse gap-3 *:pointer-events-auto',
					measure?.active && 'hidden',
				)}
				style={{ bottom: Math.max(bottomInset, ATTRIBUTION_PX) + GAP_PX }}
			>
				{/* From the bottom up: the order on screen is the reverse. */}
				<button
					type="button"
					aria-label={t('workspace.phone.map.locate')}
					aria-busy={locate.busy}
					className={cn(BUTTON_CLASS, locate.busy && 'animate-pulse')}
					onClick={locate.run}
				>
					<LocateFixed className="size-5" aria-hidden="true" />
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
					aria-label={t('workspace.map.display.title')}
					data-testid="map-settings-trigger"
					className={BUTTON_CLASS}
					onClick={() => setPanel('settings')}
				>
					<SlidersHorizontal className="size-5" aria-hidden="true" />
				</button>
				{measure?.available && (
					<button
						type="button"
						aria-label={t('workspace.map.measure.trigger')}
						data-testid="phone-measure-trigger"
						className={BUTTON_CLASS}
						onClick={measure.toggle}
					>
						<Ruler className="size-5" aria-hidden="true" />
					</button>
				)}
				<Phone3dButton terrain={settings.terrain} />
			</div>
			{panel === 'settings' && (
				<PhoneMapPanel title={t('workspace.map.display.title')} onClose={close} dim={false}>
					<PhoneMapDisplay settings={settings} />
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
