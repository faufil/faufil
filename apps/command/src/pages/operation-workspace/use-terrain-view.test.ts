import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TERRAIN_SOURCE_ID } from '@/lib/map-terrain'

import { TERRAIN_UNAVAILABLE_TOAST_ID, useMapTerrain } from './use-map-terrain'
import { fakeViewMap } from './use-terrain-view.test-kit'

// The 3D view's one state (2D always flat, 3D always tilted) and its wait for the relief.

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

function renderView(fake: ReturnType<typeof fakeViewMap>) {
	return renderHook(
		({ flat }) =>
			useMapTerrain({
				...{ mapRef: fake.mapRef, mapLoaded: true, styleId: 'streets' },
				...{ flat, onSettled: () => {} },
			}),
		{ initialProps: { flat: false } },
	)
}

beforeEach(() => {
	window.localStorage.clear()
	vi.clearAllMocks()
})
afterEach(() => vi.useRealTimers())

describe('the 3D view', () => {
	it('keeps a 2D map flat: no gesture can tilt it', () => {
		const fake = fakeViewMap()
		renderView(fake)
		expect(fake.pitchBounds()).toEqual([0, 0])
	})

	it('waits for the relief before tilting, then keeps the map between 30° and 60°', () => {
		const fake = fakeViewMap()
		const { result } = renderView(fake)
		act(() => result.current.setEnabled(true))
		expect(result.current.loading).toBe(true)
		expect(result.current.shown3d).toBe(false)
		expect(fake.pitch()).toBe(0)
		act(() => fake.reliefArrives())
		expect(result.current.loading).toBe(false)
		expect(fake.pitch()).toBe(60)
		act(() => fake.fire('moveend'))
		expect(fake.pitchBounds()).toEqual([30, 60])
		act(() => result.current.setEnabled(false))
		act(() => fake.fire('moveend'))
		expect(fake.pitch()).toBe(0)
		expect(fake.pitchBounds()).toEqual([0, 0])
	})

	it('locks the pitch even when the ease is instant (reduced motion)', () => {
		const fake = fakeViewMap()
		const ease = fake.map.easeTo.getMockImplementation()
		fake.map.easeTo.mockImplementation((options) => {
			ease?.(options)
			fake.fire('moveend') // MapLibre ends a zero-length ease inside easeTo
		})
		const { result } = renderView(fake)
		act(() => result.current.setEnabled(true))
		act(() => fake.reliefArrives())
		expect(fake.pitchBounds()).toEqual([30, 60])
		act(() => result.current.setEnabled(false))
		expect(fake.pitchBounds()).toEqual([0, 0])
	})

	it('a second click while loading cancels: no tilt, no relief', () => {
		const fake = fakeViewMap({ sourceLoaded: false })
		const { result } = renderView(fake)
		act(() => result.current.setEnabled(true))
		act(() => result.current.setEnabled(false))
		act(() => fake.fire('idle'))
		expect(result.current.loading).toBe(false)
		expect(fake.sources.size).toBe(0)
		expect(fake.pitch()).toBe(0)
	})

	it('stays in 2D with « Relief indisponible » when the relief server answers nothing', () => {
		const fake = fakeViewMap()
		const { result } = renderView(fake)
		act(() => result.current.setEnabled(true))
		act(() => {
			fake.fire('error', { sourceId: TERRAIN_SOURCE_ID, tile: {} })
			fake.fire('idle')
		})
		expect(result.current.enabled).toBe(false)
		expect(fake.pitch()).toBe(0)
		expect(fake.sources.size).toBe(0)
		expect(toast).toHaveBeenCalledWith('workspace.map.terrain.unavailable', {
			id: TERRAIN_UNAVAILABLE_TOAST_ID,
		})
		// The choice stays on the workstation: the next page load tries again.
		expect(window.localStorage.getItem('faufil-map-terrain')).toBe('true')
	})

	it('stays in 2D when the relief is not ready after 5 seconds', () => {
		vi.useFakeTimers()
		const fake = fakeViewMap({ sourceLoaded: false })
		const { result } = renderView(fake)
		act(() => result.current.setEnabled(true))
		act(() => vi.advanceTimersByTime(4999))
		expect(result.current.loading).toBe(true)
		act(() => vi.advanceTimersByTime(1))
		expect(result.current.enabled).toBe(false)
		expect(fake.pitch()).toBe(0)
		expect(toast).toHaveBeenCalledOnce()
	})

	it('a tool opened in 3D lays the map flat and locked, then gives the tilt back', () => {
		const fake = fakeViewMap()
		const { result, rerender } = renderView(fake)
		act(() => result.current.setEnabled(true))
		act(() => fake.reliefArrives())
		rerender({ flat: true })
		expect(fake.pitchBounds()).toEqual([0, 0])
		rerender({ flat: false })
		act(() => fake.fire('moveend'))
		expect(fake.pitch()).toBe(60)
		expect(fake.pitchBounds()).toEqual([30, 60])
	})
})
