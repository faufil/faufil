import { useCallback, useRef } from 'react'
import type { MapWheelEvent } from 'react-map-gl/maplibre'

// The operator's gestures carry an `originalEvent`, except a lone wheel notch: MapLibre
// 5.24 starts that zoom from a timeout and drops the event. So the notch marks the move it
// starts, if that move starts within this window. Counted to the start of the move, not its
// end: on a busy machine the zoom itself can last over a second.
const WHEEL_GESTURE_WINDOW_MS = 1_000

export type WheelHandler = (event: MapWheelEvent) => void

export function useWheelGesture(): { handleWheel: WheelHandler; takeWheelMove: () => boolean } {
	const lastWheelAtRef = useRef(Number.NEGATIVE_INFINITY)
	const wheelMoveRef = useRef(false)
	const handleWheel = useCallback((event: MapWheelEvent) => {
		lastWheelAtRef.current = Date.now()
		event.target.once('movestart', () => {
			if (Date.now() - lastWheelAtRef.current < WHEEL_GESTURE_WINDOW_MS) wheelMoveRef.current = true
		})
	}, [])
	// Whether the move that just ended was started by a wheel notch; the next one starts afresh.
	const takeWheelMove = useCallback(() => {
		const fromWheel = wheelMoveRef.current
		wheelMoveRef.current = false
		return fromWheel
	}, [])
	return { handleWheel, takeWheelMove }
}
