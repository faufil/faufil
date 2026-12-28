import {
	type MapViewport,
	edgeLabelPoint,
	viewPlacement,
	zoneDirectionDegrees,
} from './offline-zone-edge'

// A zone about 7.9 × 11 km around Glandasse; a 400 × 700 screen at zoom 14 shows
// about 1.4 × 2.4 km at that latitude (3.4 m a pixel).
const ZONE = { west: 5.4, south: 44.7, east: 5.5, north: 44.8 }
const SCREEN = { width: 400, height: 700 }

function at(lon: number, lat: number, bearing = 0, zoom = 14): MapViewport {
	return { center: [lon, lat], zoom, bearing }
}

describe('viewPlacement', () => {
	it('inside: the whole screen shows the zone', () => {
		expect(viewPlacement(at(5.45, 44.75), SCREEN, ZONE)).toBe('inside')
	})

	it('straddling: the screen shows the edge', () => {
		expect(viewPlacement(at(5.5, 44.75), SCREEN, ZONE)).toBe('straddling')
	})

	it('outside: the screen shows none of the zone', () => {
		expect(viewPlacement(at(5.6, 44.75), SCREEN, ZONE)).toBe('outside')
	})

	it('counts the turned screen: a corner reaching in makes it straddle', () => {
		// 1 km east of the edge: upright, the screen's half-width (0.7 km) stops short;
		// turned 45°, its corners reach 1.3 km sideways.
		const lon = 5.5 + 0.0127
		expect(viewPlacement(at(lon, 44.75), SCREEN, ZONE)).toBe('outside')
		expect(viewPlacement(at(lon, 44.75, 45), SCREEN, ZONE)).toBe('straddling')
	})

	it('a turned screen near an edge is no longer wholly inside', () => {
		// 0.9 km inside: under the half-height (1.2 km) the screen spans once turned.
		const lon = 5.5 - 0.0114
		expect(viewPlacement(at(lon, 44.75), SCREEN, ZONE)).toBe('inside')
		expect(viewPlacement(at(lon, 44.75, 90), SCREEN, ZONE)).toBe('straddling')
	})
})

describe('zoneDirectionDegrees', () => {
	it('points left when the zone is west, map upright', () => {
		expect(zoneDirectionDegrees(at(5.6, 44.75), ZONE)).toBe(270)
	})

	it('points down when the zone is south', () => {
		expect(zoneDirectionDegrees(at(5.45, 44.9), ZONE)).toBe(180)
	})

	it('points to the nearest corner from a diagonal', () => {
		const degrees = zoneDirectionDegrees(at(5.6, 44.9), ZONE)
		expect(degrees).toBeGreaterThan(180)
		expect(degrees).toBeLessThan(270)
	})

	it('follows the map turn: west is up when the map faces west', () => {
		expect(zoneDirectionDegrees(at(5.6, 44.75, 270), ZONE)).toBe(0)
		expect(zoneDirectionDegrees(at(5.6, 44.75, 90), ZONE)).toBe(180)
	})
})

describe('edgeLabelPoint', () => {
	it('sits on the nearest edge, level with the centre, when it is on screen', () => {
		const point = edgeLabelPoint(at(5.495, 44.75), SCREEN, ZONE)
		expect(point?.lon).toBeCloseTo(5.5, 6)
		expect(point?.lat).toBeCloseTo(44.75, 6)
	})

	it('is null when no edge is on screen', () => {
		expect(edgeLabelPoint(at(5.45, 44.75), SCREEN, ZONE)).toBeNull()
		expect(edgeLabelPoint(at(5.6, 44.75), SCREEN, ZONE)).toBeNull()
	})
})
