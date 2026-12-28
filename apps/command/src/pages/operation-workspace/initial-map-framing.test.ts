import { describe, expect, it } from 'vitest'

import { resolveInitialMapFraming } from './initial-map-framing'

describe('resolveInitialMapFraming (the map stops opening on Paris)', () => {
	it('frames on the Opération Périmètre when one is declared, even with positioned Moyens available', () => {
		const result = resolveInitialMapFraming({
			perimeter: { west: 2, south: 45, east: 3, north: 46 },
			points: [{ lat: 48.8566, lon: 2.3522 }],
			lastViewed: { lat: 43.6, lon: 1.44, zoom: 12 },
		})
		expect(result).toEqual({
			kind: 'bounds',
			sw: { lat: 45, lon: 2 },
			ne: { lat: 46, lon: 3 },
		})
	})

	it('frames on the Moyens/POI emprise when there is no Périmètre', () => {
		const result = resolveInitialMapFraming({
			perimeter: null,
			points: [
				{ lat: 45.75, lon: 4.85 },
				{ lat: 45.77, lon: 4.87 },
			],
			lastViewed: null,
		})
		expect(result.kind).toBe('bounds')
	})

	it('prefers the Moyens/POI emprise over the last-viewed framing when there is no Périmètre but both are available', () => {
		const result = resolveInitialMapFraming({
			perimeter: null,
			points: [
				{ lat: 45.75, lon: 4.85 },
				{ lat: 45.77, lon: 4.87 },
			],
			lastViewed: { lat: 43.6, lon: 1.44, zoom: 12 },
		})
		expect(result.kind).toBe('bounds')
	})

	it('falls back to the last-viewed framing when there is no Périmètre and no positioned Moyen/POI', () => {
		const result = resolveInitialMapFraming({
			perimeter: null,
			points: [],
			lastViewed: { lat: 43.6, lon: 1.44, zoom: 12 },
		})
		expect(result).toEqual({
			kind: 'point',
			center: { lat: 43.6, lon: 1.44 },
			zoom: 12,
		})
	})

	it('resolves to none — caller keeps its own default and never writes it to the URL — when nothing is available', () => {
		const result = resolveInitialMapFraming({ perimeter: null, points: [], lastViewed: null })
		expect(result).toEqual({ kind: 'none' })
	})
})
