import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TERRAIN_SOURCE_ID } from '@/lib/map-terrain'

import { useMapTerrain } from './use-map-terrain'
import { fakeMap } from './use-map-terrain.test-kit'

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
	it('asks Mapterhorn for nothing while the box is unticked, basemap switches included', () => {
		const fake = fakeMap()
		renderTerrain(fake)
		act(() => fake.fire('styledata'))
		expect(fake.map.addSource).not.toHaveBeenCalled()
		expect(fake.terrain()).toBeNull()
	})

	it('ticking shows the relief and tilts to 60°; unticking puts the map back flat', () => {
		const fake = fakeMap()
		const { result } = renderTerrain(fake)
		act(() => result.current.setEnabled(true))
		expect(fake.terrain()).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 1 })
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

	it('finds the box and the exaggeration again after a reload, already tilted', () => {
		const first = renderTerrain(fakeMap())
		act(() => first.result.current.setEnabled(true))
		act(() => first.result.current.setExaggeration(2))
		first.unmount()
		const fake = fakeMap()
		const { result } = renderTerrain(fake)
		expect(result.current.enabled).toBe(true)
		expect(fake.terrain()?.exaggeration).toBe(2)
		expect(fake.map.jumpTo).toHaveBeenCalledWith({ pitch: 60 })
	})

	it('lays the map flat at once while a tool is open, then gives back its 3D view', () => {
		const fake = fakeMap()
		const { result, rerender } = renderTerrain(fake)
		act(() => result.current.setEnabled(true))
		fake.map.easeTo({ pitch: 45 }) // the operator tilted it further by hand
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

	// NAVIS_TERRAIN_URL.
	it("reads the relief from the instance's own tiles, never from Mapterhorn", () => {
		const fake = fakeMap()
		const tilesUrl = 'http://192.168.1.50:8084/data/relief/{z}/{x}/{y}.webp'
		const { result } = renderTerrain(fake, { flat: false }, { tilesUrl })
		act(() => result.current.setEnabled(true))
		const requested = [...fake.sources.values()].flatMap((source) => source.tiles ?? [])
		expect(requested.length).toBeGreaterThan(0)
		expect(requested.every((url) => url === tilesUrl)).toBe(true)
	})

	it('stays in 2D with `off`, even on a workstation that had 3D ticked', () => {
		window.localStorage.setItem('faufil-map-terrain', 'true')
		const fake = fakeMap()
		const { result } = renderTerrain(fake, { flat: false }, { tilesUrl: null })
		act(() => fake.fire('styledata'))
		expect(result.current.available).toBe(false)
		expect(result.current.enabled).toBe(false)
		expect(result.current.shown3d).toBe(false)
		expect(fake.map.addSource).not.toHaveBeenCalled()
		expect(fake.map.jumpTo).not.toHaveBeenCalled()
	})
})
