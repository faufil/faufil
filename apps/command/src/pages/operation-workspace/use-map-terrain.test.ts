import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TERRAIN_SOURCE_ID } from '@/lib/map-terrain'

import { useMapTerrain } from './use-map-terrain'
import { fakeViewMap as fakeMap } from './use-terrain-view.test-kit'

function renderTerrain(
	fake: ReturnType<typeof fakeMap>,
	initial = { flat: false },
	instance: { tilesUrl?: string | null } = {},
) {
	const onSettled = vi.fn()
	const hook = renderHook(
		({ flat }) =>
			useMapTerrain({
				...{ mapRef: fake.mapRef, mapLoaded: true, styleId: 'streets' },
				...{ flat, onSettled, ...instance },
			}),
		{ initialProps: initial },
	)
	return { ...hook, onSettled }
}

beforeEach(() => window.localStorage.clear())

describe('useMapTerrain', () => {
	it('asks Mapterhorn for nothing in 2D, basemap switches included', () => {
		const fake = fakeMap()
		renderTerrain(fake)
		act(() => fake.fire('styledata'))
		expect(fake.map.addSource).not.toHaveBeenCalled()
		expect(fake.terrain()).toBeNull()
	})

	it('ticking shows the relief, tilts to 60° once it arrives; unticking lays the map flat', () => {
		const fake = fakeMap()
		const { result } = renderTerrain(fake)
		act(() => result.current.setEnabled(true))
		expect(fake.terrain()).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 1 })
		act(() => fake.reliefArrives())
		expect(fake.map.easeTo).toHaveBeenLastCalledWith({ pitch: 60 })
		expect(result.current.shown3d).toBe(true)
		act(() => result.current.setEnabled(false))
		expect(fake.terrain()).toBeNull()
		expect(fake.sources.size).toBe(0)
		expect(fake.map.easeTo).toHaveBeenLastCalledWith({ pitch: 0 })
	})

	it('changes the exaggeration without reloading anything', () => {
		const fake = fakeMap()
		const { result } = renderTerrain(fake)
		act(() => result.current.setEnabled(true))
		act(() => result.current.setExaggeration(3))
		expect(fake.terrain()?.exaggeration).toBe(3)
		expect(fake.map.addSource).toHaveBeenCalledTimes(2) // terrain + hillshade, once each
	})

	it('finds the 3D view and the exaggeration again after a reload, then the same wait', () => {
		const first = renderTerrain(fakeMap())
		act(() => first.result.current.setEnabled(true))
		act(() => first.result.current.setExaggeration(2))
		first.unmount()
		const fake = fakeMap()
		const { result } = renderTerrain(fake)
		expect(result.current.enabled).toBe(true)
		expect(fake.terrain()?.exaggeration).toBe(2)
		act(() => fake.reliefArrives())
		expect(fake.pitch()).toBe(60)
	})

	it('lays the map flat at once while a tool is open, then gives back its 3D view', () => {
		const fake = fakeMap()
		const { result, rerender } = renderTerrain(fake)
		act(() => result.current.setEnabled(true))
		act(() => fake.reliefArrives())
		fake.map.easeTo({ pitch: 45 }) // the operator tilted it by hand
		rerender({ flat: true })
		expect(fake.terrain()).toBeNull()
		expect(fake.map.jumpTo).toHaveBeenLastCalledWith({ pitch: 0 })
		expect(result.current.enabled).toBe(true)
		expect(result.current.shown3d).toBe(false)
		rerender({ flat: false })
		expect(fake.terrain()).not.toBeNull()
		expect(fake.map.easeTo).toHaveBeenLastCalledWith({ pitch: 45 })
	})

	it('lays out the markers again once the relief has loaded', () => {
		const fake = fakeMap()
		const { result, onSettled } = renderTerrain(fake)
		act(() => result.current.setEnabled(true))
		act(() => fake.fire('sourcedata', { sourceId: TERRAIN_SOURCE_ID, isSourceLoaded: true }))
		expect(onSettled).not.toHaveBeenCalled()
		act(() => fake.fire('idle'))
		expect(onSettled).toHaveBeenCalledTimes(1)
	})

	it("reads the relief from the instance's own tiles, never from Mapterhorn", () => {
		const fake = fakeMap()
		const tilesUrl = 'http://192.168.1.50:8084/data/relief/{z}/{x}/{y}.webp'
		const { result } = renderTerrain(fake, { flat: false }, { tilesUrl })
		act(() => result.current.setEnabled(true))
		const requested = [...fake.sources.values()].flatMap((source) => source.tiles ?? [])
		expect(requested.length).toBeGreaterThan(0)
		expect(requested.every((url) => url === tilesUrl)).toBe(true)
	})

	it('stays in 2D with `off`, even on a workstation that had 3D kept', () => {
		window.localStorage.setItem('faufil-map-terrain', 'true')
		const fake = fakeMap()
		const { result } = renderTerrain(fake, { flat: false }, { tilesUrl: null })
		act(() => fake.fire('styledata'))
		expect(result.current.available).toBe(false)
		expect(result.current.enabled).toBe(false)
		expect(fake.map.addSource).not.toHaveBeenCalled()
	})
})
