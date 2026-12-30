import { vi } from 'vitest'

import { TERRAIN_SOURCE_ID } from '@/lib/map-terrain'

import { fakeMap } from './use-map-terrain.test-kit'

// fakeMap, plus what the 3D view's camera drives: pitch bounds, framing, and whether the
// relief tiles in view have all arrived (`sourceLoaded`).
export function fakeViewMap({ sourceLoaded = true }: { sourceLoaded?: boolean } = {}) {
	const fake = fakeMap()
	const bounds = { min: 0, max: 60 }
	const clamp = () => {
		const pitch = Math.min(Math.max(fake.pitch(), bounds.min), bounds.max)
		if (pitch !== fake.pitch()) fake.map.jumpTo({ pitch })
	}
	Object.assign(fake.map, {
		isSourceLoaded: (id: string) => fake.sources.has(id) && sourceLoaded,
		getBearing: () => 0,
		cameraForBounds: vi.fn(),
		setMinPitch: vi.fn((value: number) => {
			if (value > bounds.max) throw new Error('minPitch above maxPitch')
			bounds.min = value
			clamp()
		}),
		setMaxPitch: vi.fn((value: number) => {
			if (value < bounds.min) throw new Error('maxPitch below minPitch')
			bounds.max = value
			clamp()
		}),
	})
	return {
		...fake,
		pitchBounds: () => [bounds.min, bounds.max],
		// The relief of the view has arrived: one tile, then the map goes idle.
		reliefArrives: () => {
			fake.fire('sourcedata', { sourceId: TERRAIN_SOURCE_ID, tile: {} })
			fake.fire('idle')
		},
	}
}
