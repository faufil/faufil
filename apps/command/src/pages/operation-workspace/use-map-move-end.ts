import { useCallback, useEffect, useRef } from 'react'
import type { ViewStateChangeEvent } from 'react-map-gl/maplibre'

import { persistLastViewedFraming } from '@/lib/map-preferences'

import { type WheelHandler, useWheelGesture } from './use-wheel-gesture'

// The map's 'moveend' handling. Both writes are debounced, since one gesture emits many
// 'moveend' events while momentum settles.
export function useMapMoveEnd({
	operationId,
	onSettle,
	onViewStateChange,
	reportMapBounds,
}: {
	operationId: string
	// Undebounced: every settle, gesture or not (spiderfy re-projection).
	onSettle: () => void
	onViewStateChange: (state: { lat: number; lon: number; zoom: number }) => void
	// The POI panel's bounds follow every move, gesture or not.
	reportMapBounds: () => void
}): { handleMoveEnd: (event: ViewStateChangeEvent) => void; handleWheel: WheelHandler } {
	// Separate timers: a programmatic move must not cancel a gesture still pending.
	const viewStateTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
	const boundsTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

	const { handleWheel, takeWheelMove } = useWheelGesture()

	useEffect(
		() => () => {
			clearTimeout(viewStateTimerRef.current)
			clearTimeout(boundsTimerRef.current)
		},
		[],
	)

	const handleMoveEnd = useCallback(
		(event: ViewStateChangeEvent) => {
			onSettle()
			clearTimeout(boundsTimerRef.current)
			boundsTimerRef.current = setTimeout(reportMapBounds, 300)

			// Only a gesture: one with an `originalEvent`, or a lone wheel notch (see
			// use-wheel-gesture.ts). A resize or the auto-framing must neither reach the URL nor be
			// remembered: the default center would then pass for a viewport the operator chose.
			const fromWheel = takeWheelMove()
			if (!event.originalEvent && !fromWheel) return
			const { latitude: lat, longitude: lon, zoom } = event.viewState
			clearTimeout(viewStateTimerRef.current)
			viewStateTimerRef.current = setTimeout(() => {
				onViewStateChange({ lat, lon, zoom })
				persistLastViewedFraming(window.localStorage, operationId, { lat, lon, zoom })
			}, 300)
		},
		[operationId, onSettle, onViewStateChange, reportMapBounds, takeWheelMove],
	)

	return { handleMoveEnd, handleWheel }
}
