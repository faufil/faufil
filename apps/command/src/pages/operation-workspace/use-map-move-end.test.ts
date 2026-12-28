import { renderHook } from '@testing-library/react'
import type { ViewStateChangeEvent } from 'react-map-gl/maplibre'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { loadLastViewedFraming } from '@/lib/map-preferences'

import { useMapMoveEnd } from './use-map-move-end'

const move = (latitude: number, originalEvent?: object) =>
	({
		viewState: { latitude, longitude: 4.8, zoom: 12 },
		originalEvent,
	}) as unknown as ViewStateChangeEvent

function setUp() {
	const spies = {
		onSettle: vi.fn(),
		onViewStateChange: vi.fn(),
		reportMapBounds: vi.fn(),
	}
	const { result } = renderHook(() => useMapMoveEnd({ operationId: 'op-1', ...spies }))
	return { ...result.current, ...spies }
}

describe('useMapMoveEnd', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		window.localStorage.clear()
	})
	afterEach(() => vi.useRealTimers())

	it('writes and remembers the camera after a gesture', () => {
		const { handleMoveEnd, onViewStateChange } = setUp()
		handleMoveEnd(move(45, {}))
		vi.advanceTimersByTime(300)
		expect(onViewStateChange).toHaveBeenCalledWith({ lat: 45, lon: 4.8, zoom: 12 })
		expect(loadLastViewedFraming(window.localStorage, 'op-1')).toEqual({
			lat: 45,
			lon: 4.8,
			zoom: 12,
		})
	})

	it('neither writes nor remembers a move nobody asked for, but still reports the bounds', () => {
		const { handleMoveEnd, onViewStateChange, reportMapBounds, onSettle } = setUp()
		handleMoveEnd(move(48.8566))
		vi.advanceTimersByTime(300)
		expect(onViewStateChange).not.toHaveBeenCalled()
		expect(loadLastViewedFraming(window.localStorage, 'op-1')).toBeNull()
		expect(reportMapBounds).toHaveBeenCalled()
		expect(onSettle).toHaveBeenCalled()
	})

	it('keeps a pending gesture when a programmatic move follows it', () => {
		const { handleMoveEnd, onViewStateChange } = setUp()
		handleMoveEnd(move(45, {}))
		vi.advanceTimersByTime(100)
		handleMoveEnd(move(48.8566))
		vi.advanceTimersByTime(300)
		expect(onViewStateChange).toHaveBeenCalledTimes(1)
		expect(onViewStateChange).toHaveBeenCalledWith({ lat: 45, lon: 4.8, zoom: 12 })
	})
})
