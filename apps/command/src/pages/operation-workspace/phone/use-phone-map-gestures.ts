import { type RefObject, useCallback } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import { useLongPressMenu, usePoiTapMenu } from './use-long-press-menu'

// The phone's gestures on the map's box: the long press for the right click,
// the touch on a POI for its summary. On the canvas, the long press fires MapLibre's own
// `contextmenu` event at the finger, the one use-map-canvas-menu.ts listens to: a sent DOM event
// would not reach it (MapLibre takes it only between a mouse's `mousedown` and `mouseup`).
// While « Mesurer » takes the touches (`measuring`), a POI touched goes to the measure.
export function usePhoneMapGestures(
	ref: RefObject<HTMLElement | null>,
	phone: boolean,
	mapRef: RefObject<MapRef | null>,
	measuring = false,
) {
	const onCanvasMenu = useCallback(
		(x: number, y: number) => {
			const map = mapRef.current?.getMap()
			if (!map) return
			const box = map.getCanvasContainer().getBoundingClientRect()
			const lngLat = map.unproject([x - box.left, y - box.top])
			map.fire('contextmenu', {
				point: map.project(lngLat),
				lngLat,
				originalEvent: new MouseEvent('contextmenu', { clientX: x, clientY: y, button: 2 }),
				preventDefault: () => {},
			})
		},
		[mapRef],
	)
	useLongPressMenu(ref, phone, onCanvasMenu)
	usePoiTapMenu(ref, phone && !measuring)
}
