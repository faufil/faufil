import { renderHook } from '@testing-library/react'
import type { MapRef } from 'react-map-gl/maplibre'
import { describe, expect, it, vi } from 'vitest'

import { paddedCenterPoint, useMapBottomInset } from './use-map-bottom-inset'

const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 }

describe('paddedCenterPoint', () => {
	it('is the middle of what the panel leaves visible', () => {
		// 390 x 700 map, a 350 px panel: the visible part is 0..350, its middle 175.
		expect(paddedCenterPoint({ width: 390, height: 700 }, NO_PADDING, 350)).toEqual([195, 175])
		expect(paddedCenterPoint({ width: 390, height: 700 }, NO_PADDING, 0)).toEqual([195, 350])
	})
})

function fakeMap(center: { lat: number; lng: number }) {
	const map = {
		getPadding: vi.fn(() => ({ ...NO_PADDING })),
		getCenter: () => center,
		getContainer: () => ({ clientWidth: 390, clientHeight: 700 }),
		unproject: vi.fn(([x, y]: [number, number]) => ({ lng: x, lat: y })),
		setPadding: vi.fn(),
		jumpTo: vi.fn(),
	}
	const ref = { current: { getMap: () => map } as unknown as MapRef }
	return { map, ref }
}

describe('useMapBottomInset', () => {
	it('keeps what is on screen in place when the panel changes height', () => {
		const { map, ref } = fakeMap({ lat: 44.7, lng: 5.4 })
		renderHook(() => useMapBottomInset(ref, true, 350))
		expect(map.unproject).toHaveBeenCalledWith([195, 175])
		expect(map.jumpTo).toHaveBeenCalledWith({
			center: { lng: 195, lat: 175 },
			padding: { ...NO_PADDING, bottom: 350 },
		})
	})

	it('leaves the default center alone before the first framing', () => {
		const { map, ref } = fakeMap({ lat: 46.6, lng: 2.4 })
		renderHook(() => useMapBottomInset(ref, true, 350))
		expect(map.setPadding).toHaveBeenCalledWith({ ...NO_PADDING, bottom: 350 })
		expect(map.jumpTo).not.toHaveBeenCalled()
	})

	it('does nothing on a desktop, nor before the map has loaded', () => {
		const { map, ref } = fakeMap({ lat: 44.7, lng: 5.4 })
		renderHook(() => useMapBottomInset(ref, true))
		renderHook(() => useMapBottomInset(ref, false, 350))
		expect(map.jumpTo).not.toHaveBeenCalled()
		expect(map.setPadding).not.toHaveBeenCalled()
	})
})
