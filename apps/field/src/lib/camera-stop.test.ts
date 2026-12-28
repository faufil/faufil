import { NAVIGATION_ZOOM, resolveCameraFramingStop } from './camera-stop'
import type { LocationReading } from './location/types'

const reading: LocationReading = {
	lat: 48.8,
	lon: 2.3,
	accuracy: 5,
	heading: null,
	speed: null,
	batteryLevel: null,
	capturedAt: new Date('2026-01-01T00:00:00Z'),
}

describe('resolveCameraFramingStop', () => {
	it('prefers a located POI over everything else', () => {
		const stop = resolveCameraFramingStop({
			locatedPoi: { lat: 1, lon: 2 },
			locatedMoyen: { lat: 3, lon: 4 },
			lastReading: reading,
			navigationMode: false,
			operationFraming: { kind: 'point', center: { lat: 5, lon: 6 } },
		})
		expect(stop).toEqual({ center: [2, 1], zoom: 15 })
	})

	it('prefers a located Moyen over the live position', () => {
		const stop = resolveCameraFramingStop({
			locatedPoi: null,
			locatedMoyen: { lat: 3, lon: 4 },
			lastReading: reading,
			navigationMode: false,
			operationFraming: { kind: 'none' },
		})
		expect(stop).toEqual({ center: [4, 3], zoom: 15 })
	})

	it('follows the live position at zoom 15 outside Navigation mode', () => {
		const stop = resolveCameraFramingStop({
			locatedPoi: null,
			locatedMoyen: undefined,
			lastReading: reading,
			navigationMode: false,
			operationFraming: { kind: 'none' },
		})
		expect(stop).toEqual({ center: [2.3, 48.8], zoom: 15 })
	})

	it('follows the live position at NAVIGATION_ZOOM while navigating', () => {
		const stop = resolveCameraFramingStop({
			locatedPoi: null,
			locatedMoyen: undefined,
			lastReading: reading,
			navigationMode: true,
			operationFraming: { kind: 'none' },
		})
		expect(stop).toEqual({ center: [2.3, 48.8], zoom: NAVIGATION_ZOOM })
	})

	it('falls back to the operation-wide bounds framing', () => {
		const stop = resolveCameraFramingStop({
			locatedPoi: null,
			locatedMoyen: undefined,
			lastReading: null,
			navigationMode: false,
			operationFraming: {
				kind: 'bounds',
				sw: { lat: 1, lon: 2 },
				ne: { lat: 3, lon: 4 },
			},
		})
		expect(stop).toEqual({ bounds: [2, 1, 4, 3] })
	})

	it('falls back to the operation-wide point framing', () => {
		const stop = resolveCameraFramingStop({
			locatedPoi: null,
			locatedMoyen: undefined,
			lastReading: null,
			navigationMode: false,
			operationFraming: { kind: 'point', center: { lat: 5, lon: 6 } },
		})
		expect(stop).toEqual({ center: [6, 5], zoom: 15 })
	})

	it('resolves to an empty stop when there is nothing real to frame on', () => {
		const stop = resolveCameraFramingStop({
			locatedPoi: null,
			locatedMoyen: undefined,
			lastReading: null,
			navigationMode: false,
			operationFraming: { kind: 'none' },
		})
		expect(stop).toEqual({})
	})
})
