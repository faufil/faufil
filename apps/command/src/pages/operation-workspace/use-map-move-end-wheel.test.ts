import { renderHook } from '@testing-library/react'
import type { MapWheelEvent, ViewStateChangeEvent } from 'react-map-gl/maplibre'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useMapMoveEnd } from './use-map-move-end'

// A lone wheel notch's move carries no event: the notch itself marks it.
const move = (latitude: number) =>
	({ viewState: { latitude, longitude: 4.8, zoom: 12 } }) as unknown as ViewStateChangeEvent

// The map behind a wheel event: what MapLibre does with a 'movestart' listener.
function wheelOn() {
	const listeners: (() => void)[] = []
	const target = { once: (_type: 'movestart', listener: () => void) => listeners.push(listener) }
	const moveStarts = () => {
		for (const listener of listeners.splice(0)) listener()
	}
	return { event: { target } as unknown as MapWheelEvent, moveStarts }
}

function setUp() {
	const onViewStateChange = vi.fn()
	const { result } = renderHook(() =>
		useMapMoveEnd({
			operationId: 'op-1',
			onSettle: vi.fn(),
			onViewStateChange,
			reportMapBounds: vi.fn(),
		}),
	)
	return { ...result.current, onViewStateChange, wheel: wheelOn() }
}

describe('useMapMoveEnd after a wheel notch', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		window.localStorage.clear()
	})
	afterEach(() => vi.useRealTimers())

	it('writes the camera after a lone wheel notch, whose move carries no event', () => {
		const { handleMoveEnd, handleWheel, onViewStateChange, wheel } = setUp()
		handleWheel(wheel.event)
		vi.advanceTimersByTime(40)
		wheel.moveStarts()
		vi.advanceTimersByTime(210)
		handleMoveEnd(move(45))
		vi.advanceTimersByTime(300)
		expect(onViewStateChange).toHaveBeenCalledWith({ lat: 45, lon: 4.8, zoom: 12 })
	})

	// On a busy machine the notch's zoom can end well after a second.
	it('writes the camera after a lone wheel notch whose zoom ends late', () => {
		const { handleMoveEnd, handleWheel, onViewStateChange, wheel } = setUp()
		handleWheel(wheel.event)
		vi.advanceTimersByTime(300)
		wheel.moveStarts()
		vi.advanceTimersByTime(1_500)
		handleMoveEnd(move(45))
		vi.advanceTimersByTime(300)
		expect(onViewStateChange).toHaveBeenCalledWith({ lat: 45, lon: 4.8, zoom: 12 })
	})

	it('no longer attributes a move to a wheel notch that is long gone', () => {
		const { handleMoveEnd, handleWheel, onViewStateChange, wheel } = setUp()
		handleWheel(wheel.event)
		vi.advanceTimersByTime(1_000)
		wheel.moveStarts()
		handleMoveEnd(move(48.8566))
		vi.advanceTimersByTime(300)
		expect(onViewStateChange).not.toHaveBeenCalled()
	})

	it('attributes only the move the notch started, not the next one', () => {
		const { handleMoveEnd, handleWheel, onViewStateChange, wheel } = setUp()
		handleWheel(wheel.event)
		wheel.moveStarts()
		handleMoveEnd(move(45))
		vi.advanceTimersByTime(1_500)
		handleMoveEnd(move(48.8566))
		vi.advanceTimersByTime(300)
		expect(onViewStateChange).toHaveBeenCalledTimes(1)
		expect(onViewStateChange).toHaveBeenCalledWith({ lat: 45, lon: 4.8, zoom: 12 })
	})
})
