import { describe, expect, it } from 'vitest'

import { isAtCenter, readMapView, viewCenterOf } from './view-center'

describe('readMapView', () => {
	// A tilted map: the bounds reach far toward the horizon, so their middle is not the center.
	const map = {
		getBounds: () => ({
			getNorth: () => 48,
			getSouth: () => 45,
			getEast: () => 5,
			getWest: () => 4,
		}),
		getCenter: () => ({ lat: 45.4, lng: 4.5 }),
	}

	it('reports the bounds and the camera center, which differ on a tilted map', () => {
		expect(readMapView(map)).toEqual({
			north: 48,
			south: 45,
			east: 5,
			west: 4,
			center: { lat: 45.4, lon: 4.5 },
		})
	})
})

describe('viewCenterOf', () => {
	const view = { north: 48, south: 45, east: 5, west: 4, center: { lat: 45.4, lon: 4.5 } }

	it('takes the camera center over the URL, which lags an auto-framing', () => {
		expect(viewCenterOf(view, { lat: 48, lon: 2 })).toEqual({ lat: 45.4, lon: 4.5 })
		expect(viewCenterOf(view, undefined)).toEqual({ lat: 45.4, lon: 4.5 })
	})

	it('falls back to the URL, then to nothing', () => {
		expect(viewCenterOf(null, { lat: 48, lon: 2 })).toEqual({ lat: 48, lon: 2 })
		expect(viewCenterOf(null, {})).toBeUndefined()
	})
})

describe('isAtCenter (auto-framing only takes over an untouched camera)', () => {
	const paris = { lat: 48.8566, lon: 2.3522 }

	it('tells the untouched default from a camera someone aimed elsewhere', () => {
		expect(isAtCenter({ lat: 48.8566, lng: 2.3522 }, paris)).toBe(true)
		expect(isAtCenter({ lat: 45.764, lng: 4.8357 }, paris)).toBe(false)
	})
})
