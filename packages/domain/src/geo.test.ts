import { describe, expect, it } from 'vitest'

import {
	bearingDegrees,
	circlePolygon,
	computeMapFraming,
	destinationPoint,
	haversineDistanceMeters,
	perimeterSuggestionFromFraming,
	perimeterToMapFraming,
	routeIntersectsPolygon,
} from './geo'
import type { RouteGeometry } from './routing'
import { zoneGeometrySchema } from './zone'

describe('bearingDegrees', () => {
	const origin = { lat: 45, lon: 5 }
	it('points north/east/south/west for the cardinal offsets', () => {
		expect(bearingDegrees(origin, { lat: 46, lon: 5 })).toBeCloseTo(0, 0)
		expect(bearingDegrees(origin, { lat: 45, lon: 6 })).toBeCloseTo(90, 0)
		expect(bearingDegrees(origin, { lat: 44, lon: 5 })).toBeCloseTo(180, 0)
		expect(bearingDegrees(origin, { lat: 45, lon: 4 })).toBeCloseTo(270, 0)
	})
})

describe('destinationPoint', () => {
	it('lands ~distance away on the given bearing (round-trips with haversine + bearing)', () => {
		const from = { lat: 45, lon: 5 }
		const to = destinationPoint(from, 42, 500)
		expect(haversineDistanceMeters(from, to)).toBeCloseTo(500, -1)
		expect(bearingDegrees(from, to)).toBeCloseTo(42, 0)
	})
})

describe('haversineDistanceMeters', () => {
	it('is zero for identical coordinates', () => {
		expect(haversineDistanceMeters({ lat: 45.75, lon: 4.85 }, { lat: 45.75, lon: 4.85 })).toBe(0)
	})

	it('is symmetric', () => {
		const a = { lat: 45.75, lon: 4.85 }
		const b = { lat: 45.76, lon: 4.86 }
		expect(haversineDistanceMeters(a, b)).toBeCloseTo(haversineDistanceMeters(b, a), 6)
	})

	it('approximates ~111km for one degree of latitude', () => {
		const distance = haversineDistanceMeters({ lat: 45, lon: 4.85 }, { lat: 46, lon: 4.85 })
		expect(distance).toBeGreaterThan(110_000)
		expect(distance).toBeLessThan(112_000)
	})
})

// Operation map's initial camera framing (App PC + App Terrain), replacing
// a hardcoded Paris/world default with one computed from the Operation's own
// Asset/POI positions.
describe('computeMapFraming', () => {
	it("is 'none' for an empty point list — nothing to frame, caller keeps its own fallback", () => {
		expect(computeMapFraming([])).toEqual({ kind: 'none' })
	})

	it("is 'point' for a single point — no bounding box to fit on a single coordinate", () => {
		const point = { lat: 45.75, lon: 4.85 }
		expect(computeMapFraming([point])).toEqual({ kind: 'point', center: point })
	})

	it("is 'point' when every point coincides — degenerates the same as a single point", () => {
		const point = { lat: 45.75, lon: 4.85 }
		expect(computeMapFraming([point, { ...point }, { ...point }])).toEqual({
			kind: 'point',
			center: point,
		})
	})

	it("is 'bounds' for two or more distinct points, fully containing them with margin to spare", () => {
		const points = [
			{ lat: 45.75, lon: 4.85 },
			{ lat: 45.8, lon: 4.9 },
		]
		const framing = computeMapFraming(points)

		expect(framing.kind).toBe('bounds')
		if (framing.kind !== 'bounds') throw new Error('unreachable')
		expect(framing.sw.lat).toBeLessThan(45.75)
		expect(framing.sw.lon).toBeLessThan(4.85)
		expect(framing.ne.lat).toBeGreaterThan(45.8)
		expect(framing.ne.lon).toBeGreaterThan(4.9)
	})

	it('still produces a real 2D box (not a degenerate line) when every point shares the same latitude', () => {
		const framing = computeMapFraming([
			{ lat: 45.75, lon: 4.85 },
			{ lat: 45.75, lon: 4.95 },
		])

		expect(framing.kind).toBe('bounds')
		if (framing.kind !== 'bounds') throw new Error('unreachable')
		expect(framing.ne.lat).toBeGreaterThan(framing.sw.lat)
	})

	it('ignores points outside the min/max span when computing the box (uses every point, not just the first two)', () => {
		const framing = computeMapFraming([
			{ lat: 0, lon: 0 },
			{ lat: 10, lon: 10 },
			{ lat: -5, lon: 20 },
		])

		expect(framing.kind).toBe('bounds')
		if (framing.kind !== 'bounds') throw new Error('unreachable')
		expect(framing.sw.lat).toBeLessThan(-5)
		expect(framing.ne.lat).toBeGreaterThan(10)
		expect(framing.sw.lon).toBeLessThan(0)
		expect(framing.ne.lon).toBeGreaterThan(20)
	})
})

// The Périmètre suggestion (Réglages numeric fields, and the map's
// own draw-mode "Utiliser la suggestion") derived from a Cadrage.
describe('perimeterSuggestionFromFraming', () => {
	it("is null for 'none' — nothing to suggest from an empty Operation", () => {
		expect(perimeterSuggestionFromFraming({ kind: 'none' })).toBeNull()
	})

	it("builds a fixed-margin box around a single point for 'point'", () => {
		const suggestion = perimeterSuggestionFromFraming({
			kind: 'point',
			center: { lat: 45.75, lon: 4.85 },
		})
		expect(suggestion).not.toBeNull()
		if (!suggestion) throw new Error('unreachable')
		expect(suggestion.west).toBeLessThan(4.85)
		expect(suggestion.east).toBeGreaterThan(4.85)
		expect(suggestion.south).toBeLessThan(45.75)
		expect(suggestion.north).toBeGreaterThan(45.75)
	})

	it("carries the sw/ne corners straight across for 'bounds'", () => {
		const suggestion = perimeterSuggestionFromFraming({
			kind: 'bounds',
			sw: { lat: 45.7, lon: 4.8 },
			ne: { lat: 45.9, lon: 5.0 },
		})
		expect(suggestion).toEqual({ west: 4.8, south: 45.7, east: 5.0, north: 45.9 })
	})
})

// The reverse direction of perimeterSuggestionFromFraming above: an
// already-declared Périmètre turned into the same Cadrage shape computeMapFraming
// itself returns, so a caller resolving its initial camera can treat "declared
// Périmètre" and "computed extent of known points" as the same MapFraming type
// rather than branching on two different shapes.
describe('perimeterToMapFraming', () => {
	it('always resolves to bounds — a Périmètre is a declared rectangle, never a single point', () => {
		const framing = perimeterToMapFraming({ west: 4.8, south: 45.7, east: 5.0, north: 45.9 })
		expect(framing).toEqual({
			kind: 'bounds',
			sw: { lat: 45.7, lon: 4.8 },
			ne: { lat: 45.9, lon: 5.0 },
		})
	})

	it('round-trips through perimeterSuggestionFromFraming for a bounds Cadrage', () => {
		const original = {
			kind: 'bounds' as const,
			sw: { lat: 45.7, lon: 4.8 },
			ne: { lat: 45.9, lon: 5.0 },
		}
		const perimeter = perimeterSuggestionFromFraming(original)
		if (!perimeter) throw new Error('unreachable')
		expect(perimeterToMapFraming(perimeter)).toEqual(original)
	})
})

describe('circlePolygon', () => {
	const center = { lat: 45.75, lon: 4.85 }

	it('produces a valid, closed GeoJSON Polygon (ZoneGeometry) circling the center', () => {
		const poly = circlePolygon(center, 100)

		// A valid ZoneGeometry — so it drops straight into the routing avoidPolygons.
		expect(zoneGeometrySchema.safeParse(poly).success).toBe(true)
		const ring = poly.coordinates[0]
		// Closed ring: last point repeats the first.
		expect(ring[0]).toEqual(ring[ring.length - 1])
	})

	it('places every vertex at approximately the requested radius from the center', () => {
		const radius = 250
		const ring = circlePolygon(center, radius, 32).coordinates[0]
		for (const [lon, lat] of ring) {
			const d = haversineDistanceMeters(center, { lat, lon })
			// Equirectangular sampling — a few metres of slack at this scale.
			expect(d).toBeGreaterThan(radius * 0.98)
			expect(d).toBeLessThan(radius * 1.02)
		}
	})

	it('honors the segment count (segments + 1 points, including the closing point)', () => {
		expect(circlePolygon(center, 100, 8).coordinates[0]).toHaveLength(9)
		expect(circlePolygon(center, 100, 32).coordinates[0]).toHaveLength(33)
	})
})

describe('routeIntersectsPolygon', () => {
	// A unit square [0,0]–[1,1] as a ZoneGeometry (interdite Zone polygon).
	const square = {
		type: 'Polygon' as const,
		coordinates: [
			[
				[0, 0],
				[1, 0],
				[1, 1],
				[0, 1],
				[0, 0],
			] as [number, number][],
		],
	}
	const line = (coords: [number, number][]): RouteGeometry => ({
		type: 'LineString',
		coordinates: coords,
	})

	it('is true when the route passes straight through the polygon', () => {
		expect(
			routeIntersectsPolygon(
				line([
					[-1, 0.5],
					[2, 0.5],
				]),
				square,
			),
		).toBe(true)
	})

	it('is true when a route vertex sits inside the polygon', () => {
		expect(
			routeIntersectsPolygon(
				line([
					[0.5, 0.5],
					[3, 3],
				]),
				square,
			),
		).toBe(true)
	})

	it('is false when the route stays entirely outside the polygon', () => {
		expect(
			routeIntersectsPolygon(
				line([
					[2, 2],
					[3, 3],
				]),
				square,
			),
		).toBe(false)
	})

	it('is false for a near-miss that shares no point with the polygon', () => {
		expect(
			routeIntersectsPolygon(
				line([
					[-1, -1],
					[-0.1, -0.1],
				]),
				square,
			),
		).toBe(false)
	})
})
