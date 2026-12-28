import { type RefObject, useEffect } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import { DEFAULT_MAP_CENTER } from '../default-map-center'
import { isAtCenter } from '../view-center'

// On a phone the panel covers the bottom of the map. The map's bottom padding follows it,
// so every camera move (« Localiser », a Moyen, a Zone, the first framing) centers on the part
// of the map still visible. MapLibre adds that padding to a `fitBounds` padding.

// MapLibre's own type marks each side optional; `getPadding()` always returns all four.
type Padding = { top?: number; bottom?: number; left?: number; right?: number }

/** The point on screen that becomes the map's center once its bottom padding is `bottom`. */
export function paddedCenterPoint(
	size: { width: number; height: number },
	padding: Padding,
	bottom: number,
): [number, number] {
	const { top = 0, left = 0, right = 0 } = padding
	return [(size.width + left - right) / 2, (size.height + top - bottom) / 2]
}

/** `bottomInset` is 0 on a desktop, where nothing changes. */
export function useMapBottomInset(
	mapRef: RefObject<MapRef | null>,
	mapLoaded: boolean,
	bottomInset = 0,
) {
	useEffect(() => {
		const map = mapRef.current?.getMap()
		if (!map || !mapLoaded) return
		const padding = map.getPadding()
		if (padding.bottom === bottomInset) return
		const next = { ...padding, bottom: bottomInset }
		// Not framed yet: the center stays the default one, which the first framing looks for
		// (use-map-camera.ts). Framed: the map must not move, so what is on screen stays put.
		if (isAtCenter(map.getCenter(), DEFAULT_MAP_CENTER)) {
			map.setPadding(next)
			return
		}
		const { clientWidth: width, clientHeight: height } = map.getContainer()
		const center = map.unproject(paddedCenterPoint({ width, height }, padding, bottomInset))
		map.jumpTo({ center, padding: next })
	}, [mapRef, mapLoaded, bottomInset])
}
