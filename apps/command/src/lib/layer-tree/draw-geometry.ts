import type { LayerFeatureGeometry } from '@faufil/domain'

// Checks on what the user draws, before it goes to the server.

type Position = [number, number]

function cross(o: Position, a: Position, b: Position): number {
	return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
}

// Proper crossing only: segments that merely share an endpoint (neighbours) or
// touch end to end do not count.
function segmentsCross(a: Position, b: Position, c: Position, d: Position): boolean {
	const d1 = cross(a, b, c)
	const d2 = cross(a, b, d)
	const d3 = cross(c, d, a)
	const d4 = cross(c, d, b)
	return d1 * d2 < 0 && d3 * d4 < 0
}

// A closed ring (first = last) crosses itself when two of its edges that are not
// neighbours intersect.
export function ringSelfIntersects(ring: Position[]): boolean {
	const edgeCount = ring.length - 1
	for (let i = 0; i < edgeCount; i++) {
		for (let j = i + 2; j < edgeCount; j++) {
			// The first and the last edge share the closing point.
			if (i === 0 && j === edgeCount - 1) continue
			const a = ring[i] as Position
			const b = ring[i + 1] as Position
			const c = ring[j] as Position
			const d = ring[j + 1] as Position
			if (segmentsCross(a, b, c, d)) return true
		}
	}
	return false
}

const EARTH_RADIUS_M = 6_371_008.8

// Approximate area of a ring in hectares (spherical excess on a small polygon):
// the figure shown while drawing, not a surveyed one.
export function polygonAreaHectares(ring: Position[]): number {
	const closed = ring.length > 1 && ring[0]?.join() === ring.at(-1)?.join()
	const points = closed ? ring.slice(0, -1) : ring
	if (points.length < 3) return 0
	const rad = Math.PI / 180
	let sum = 0
	for (let i = 0; i < points.length; i++) {
		const [lon1, lat1] = points[i] as Position
		const [lon2, lat2] = points[(i + 1) % points.length] as Position
		sum += (lon2 - lon1) * rad * (2 + Math.sin(lat1 * rad) + Math.sin(lat2 * rad))
	}
	return Math.abs((sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2) / 10_000
}

export type DrawnGeometryCheck = { ok: true } | { ok: false; reason: 'selfIntersecting' }

export function validateDrawnGeometry(geometry: LayerFeatureGeometry): DrawnGeometryCheck {
	if (geometry.type === 'Polygon') {
		const outer = geometry.coordinates[0] as Position[] | undefined
		if (outer && ringSelfIntersects(outer)) return { ok: false, reason: 'selfIntersecting' }
	}
	return { ok: true }
}
