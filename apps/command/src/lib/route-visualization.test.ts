import { describe, expect, it } from 'vitest'
import {
	computeRouteMidpoint,
	formatDistanceMeters,
	hasRenderableLineGeometry,
	maskTravelledPortion,
} from './route-visualization'

describe('formatDistanceMeters', () => {
	it('formats distances under 1000m in meters', () => {
		expect(formatDistanceMeters(0, 'fr')).toBe('0 m')
		expect(formatDistanceMeters(450.4, 'fr')).toBe('450 m')
		expect(formatDistanceMeters(999.9, 'en')).toBe('1000 m')
	})

	it('formats distances over 1000m in kilometers, in the reader’s language', () => {
		expect(formatDistanceMeters(1200, 'fr')).toBe('1,2 km')
		expect(formatDistanceMeters(1200, 'en')).toBe('1.2 km')
		expect(formatDistanceMeters(4250, 'en')).toBe('4.3 km')
	})
})

describe('computeRouteMidpoint', () => {
	it('returns null for empty or null coordinate arrays', () => {
		expect(computeRouteMidpoint([])).toBeNull()
		expect(computeRouteMidpoint(undefined as unknown as [number, number][])).toBeNull()
	})

	it('returns the single coordinate when array has 1 element', () => {
		expect(computeRouteMidpoint([[2.35, 48.85]])).toEqual([2.35, 48.85])
	})

	it('returns exact midpoint for a 2-point segment', () => {
		const result = computeRouteMidpoint([
			[0, 0],
			[10, 0],
		])
		expect(result).toEqual([5, 0])
	})

	it('returns exact midpoint across multiple uneven segments', () => {
		// Total length: 10 + 20 = 30. Half length = 15.
		// Segment 1 is length 10. We need 5 more units into Segment 2 (length 20, so t=0.25).
		const result = computeRouteMidpoint([
			[0, 0],
			[10, 0],
			[10, 20],
		])
		expect(result).toEqual([10, 5])
	})
})

describe('maskTravelledPortion', () => {
	const geometry = {
		type: 'LineString' as const,
		coordinates: [
			[4.85, 45.75],
			[4.85, 45.751],
			[4.85, 45.752],
		] as [number, number][],
	}

	it('returns the geometry unchanged when no position is known yet', () => {
		expect(maskTravelledPortion(geometry, undefined)).toBe(geometry)
	})

	it('drops the already-travelled portion once a position is known', () => {
		const result = maskTravelledPortion(geometry, { lat: 45.7505, lon: 4.85 })

		expect(result.coordinates[0]).toEqual([4.85, 45.7505])
		expect(result.coordinates.at(-1)).toEqual([4.85, 45.752])
	})
})

describe('hasRenderableLineGeometry', () => {
	it('accepts a normal multi-vertex line', () => {
		expect(
			hasRenderableLineGeometry({
				type: 'LineString',
				coordinates: [
					[4.85, 45.75],
					[4.85, 45.751],
				],
			}),
		).toBe(true)
	})

	it('rejects an empty line (MapLibre dash builder would crash)', () => {
		expect(hasRenderableLineGeometry({ type: 'LineString', coordinates: [] })).toBe(false)
	})

	it('rejects a single-vertex line', () => {
		expect(hasRenderableLineGeometry({ type: 'LineString', coordinates: [[4.85, 45.75]] })).toBe(
			false,
		)
	})

	it('rejects a line with a null/undefined vertex hole', () => {
		expect(
			hasRenderableLineGeometry({
				type: 'LineString',
				// The exact degenerate shape the old computeRouteProgress could emit.
				coordinates: [[4.85, 45.75], undefined] as unknown as [number, number][],
			}),
		).toBe(false)
	})

	it('rejects a line whose vertex holds a non-finite coordinate', () => {
		expect(
			hasRenderableLineGeometry({
				type: 'LineString',
				coordinates: [
					[4.85, 45.75],
					[Number.NaN, 45.751],
				],
			}),
		).toBe(false)
	})
})
