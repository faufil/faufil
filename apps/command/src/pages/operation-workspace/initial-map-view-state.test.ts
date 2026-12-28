import { describe, expect, it } from 'vitest'
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from './default-map-center'
import { initialMapViewState } from './initial-map-view-state'

describe('initialMapViewState', () => {
	it('opens on the URL viewport when there is one, at zoom 10 without a zoom', () => {
		const view = { latitude: 45.76, longitude: 4.83, zoom: 14 }
		expect(initialMapViewState({ lat: 45.76, lon: 4.83 }, 14)).toEqual(view)
		expect(initialMapViewState({ lat: 45.76, lon: 4.83 }, undefined).zoom).toBe(10)
	})

	it('falls back to the wide view of France', () => {
		expect(initialMapViewState(undefined, undefined)).toEqual({
			latitude: DEFAULT_MAP_CENTER.lat,
			longitude: DEFAULT_MAP_CENTER.lon,
			zoom: DEFAULT_MAP_ZOOM,
		})
		expect(DEFAULT_MAP_ZOOM).toBeLessThanOrEqual(6)
	})
})
