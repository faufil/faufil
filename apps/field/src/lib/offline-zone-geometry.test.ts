import { haversineDistanceMeters } from '@faufil/domain'

import {
	type Bounds,
	boundsUnion,
	distanceToBoundsMeters,
	offlineZoneGeoJSON,
	uncoveredParts,
} from './offline-zone-geometry'

const PACK: Bounds = { west: 5, south: 44, east: 6, north: 45 }

function area(parts: Bounds[]): number {
	return parts.reduce((sum, p) => sum + (p.east - p.west) * (p.north - p.south), 0)
}

describe('uncoveredParts: the Périmètre the Pack misses', () => {
	it('grown on one side: one strip', () => {
		expect(uncoveredParts({ ...PACK, east: 6.5 }, PACK)).toEqual([
			{ west: 6, south: 44, east: 6.5, north: 45 },
		])
	})

	it('grown on several sides: the strips around the Pack, without overlap', () => {
		const perimeter = { west: 4.5, south: 43.5, east: 6.5, north: 45.5 }
		const parts = uncoveredParts(perimeter, PACK)
		expect(parts).toHaveLength(4)
		expect(area(parts)).toBeCloseTo(2 * 2 - 1 * 1)
	})

	it('moved: the part outside the Pack only', () => {
		const parts = uncoveredParts({ west: 5.5, south: 44.5, east: 6.5, north: 45.5 }, PACK)
		expect(parts).toEqual([
			{ west: 6, south: 44.5, east: 6.5, north: 45.5 },
			{ west: 5.5, south: 45, east: 6, north: 45.5 },
		])
	})

	it('shrunk: nothing is missing', () => {
		expect(uncoveredParts({ west: 5.2, south: 44.2, east: 5.8, north: 44.8 }, PACK)).toEqual([])
		expect(uncoveredParts(PACK, PACK)).toEqual([])
	})

	it('disjoint: the whole Périmètre', () => {
		const far = { west: 7, south: 44, east: 8, north: 45 }
		expect(uncoveredParts(far, PACK)).toEqual([far])
		// Touching along one edge shares no area either.
		const touching = { west: 6, south: 44, east: 7, north: 45 }
		expect(uncoveredParts(touching, PACK)).toEqual([touching])
	})
})

describe('distanceToBoundsMeters', () => {
	it('inside: 0', () => {
		expect(distanceToBoundsMeters({ lat: 44.5, lon: 5.5 }, PACK)).toBe(0)
	})

	it('on the edge, or within the GPS margin: 0', () => {
		expect(distanceToBoundsMeters({ lat: 44.5, lon: 6 }, PACK)).toBe(0)
		expect(distanceToBoundsMeters({ lat: 44.5, lon: 6.0003 }, PACK)).toBe(0)
	})

	it('outside: to the nearest edge', () => {
		const point = { lat: 44.5, lon: 6.05 }
		expect(distanceToBoundsMeters(point, PACK)).toBeCloseTo(
			haversineDistanceMeters(point, { lat: 44.5, lon: 6 }),
		)
	})

	it('outside past a corner: to the corner', () => {
		const point = { lat: 45.1, lon: 6.1 }
		expect(distanceToBoundsMeters(point, PACK)).toBeCloseTo(
			haversineDistanceMeters(point, { lat: 45, lon: 6 }),
		)
	})
})

describe('offlineZoneGeoJSON', () => {
	it('veils everything outside the frame and its missing part', () => {
		const missing = [{ west: 6, south: 44, east: 6.5, north: 45 }]
		const geo = offlineZoneGeoJSON(PACK, missing, boundsUnion(PACK, ...missing))
		const veil = geo.veil.features[0]?.geometry as GeoJSON.Polygon
		expect(veil.coordinates[1]).toContainEqual([6.5, 45])
		expect(geo.missing.features).toHaveLength(1)
		expect(geo.perimeterOutline.features).toHaveLength(1)
	})

	it('draws no Périmètre outline when nothing is missing', () => {
		expect(offlineZoneGeoJSON(PACK, [], PACK).perimeterOutline.features).toEqual([])
	})
})
