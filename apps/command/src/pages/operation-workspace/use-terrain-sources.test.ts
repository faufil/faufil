import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TERRAIN_ON } from '@/lib/map-terrain-state.test-kit'

import { fakeMap } from './use-map-terrain.test-kit'
import { useTerrainSources } from './use-terrain-sources'

describe('useTerrainSources', () => {
	it('strengthens the relief seen from afar and gives the chosen one back on zooming in', () => {
		const fake = fakeMap(6)
		const map = () => fake.map as never
		renderHook(() => useTerrainSources(map, { ...TERRAIN_ON, exaggeration: 2 }))
		expect(fake.map.terrain?.exaggeration).toBe(24)
		fake.map.zoom = 11
		act(() => fake.fire('zoom'))
		expect(fake.map.terrain?.exaggeration).toBe(2)
		expect(fake.map.setTerrain).toHaveBeenCalledTimes(1) // the live terrain, never rebuilt
	})

	it('stops following the zoom once unmounted', () => {
		const fake = fakeMap(6)
		const map = () => fake.map as never
		const { unmount } = renderHook(() => useTerrainSources(map, TERRAIN_ON))
		unmount()
		fake.map.zoom = 11
		fake.fire('zoom')
		expect(fake.map.terrain?.exaggeration).toBe(12)
	})
})
