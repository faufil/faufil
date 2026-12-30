import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MapLayerMouseEvent } from 'react-map-gl/maplibre'

import { Button } from '@/components/ui/button'

import type { MapPoint } from './use-map-locate'

// « Choisir sur la carte »: a panel asks the map for one point. The next
// click on the map answers it; « Annuler » or Échap give up. Held by the workspace, so the
// answer still lands when the panel had to leave its tab for the map (a phone, a folded map).

export interface MapPointPickRequest {
	onPick: (point: MapPoint) => void
	onCancel: () => void
}

export function useMapPointPick() {
	const [request, setRequest] = useState<MapPointPickRequest | null>(null)
	const finish = useCallback(
		(point: MapPoint | null) => {
			setRequest(null)
			if (point) request?.onPick(point)
			else request?.onCancel()
		},
		[request],
	)
	return useMemo(
		() => ({
			active: request !== null,
			start: setRequest,
			cancel: () => finish(null),
			mapClick: (event: MapLayerMouseEvent) =>
				finish({ lat: event.lngLat.lat, lon: event.lngLat.lng }),
		}),
		[request, finish],
	)
}

export type MapPointPick = ReturnType<typeof useMapPointPick>

// Over the map, where its search bar stands, while a point is asked.
export function MapPointPickBanner({ pick }: { pick: MapPointPick | undefined }) {
	const { t } = useTranslation()
	const cancel = pick?.active ? pick.cancel : null
	useEffect(() => {
		if (!cancel) return
		function onKeyDown(event: KeyboardEvent) {
			if (event.key !== 'Escape') return
			event.preventDefault()
			event.stopPropagation()
			cancel?.()
		}
		window.addEventListener('keydown', onKeyDown, true)
		return () => window.removeEventListener('keydown', onKeyDown, true)
	}, [cancel])
	if (!cancel) return null
	return (
		<div className="absolute inset-x-0 top-3 z-50 flex justify-center px-3">
			<output className="flex w-full max-w-md items-center gap-3 rounded-xl border bg-card py-2 pr-2 pl-4 shadow-lg">
				<span className="flex-1 font-medium">{t('workspace.messages.place.clickMap')}</span>
				<Button type="button" variant="secondary" onClick={cancel}>
					{t('common.cancel')}
				</Button>
			</output>
		</div>
	)
}

// The map's click and cursor: the point asked for, otherwise what a click does there.
export function pointPickMapProps(
	pick: MapPointPick | undefined,
	otherwise: (event: MapLayerMouseEvent) => void,
) {
	return pick?.active ? { onClick: pick.mapClick, cursor: 'crosshair' } : { onClick: otherwise }
}
