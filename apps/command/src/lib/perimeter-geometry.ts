import type { OperationPerimeter } from '@faufil/domain'

// Pure conversions between the Périmètre's own shape
// (`OperationPerimeter`, four bounds) and the closed GeoJSON Polygon ring
// terra-draw's rectangle mode reads/writes on the map (operation-map.tsx).
// Kept pure and separate from the map component so the corner cases (a
// degenerate/empty ring) are testable without mounting terra-draw or MapLibre.

// A closed 5-point ring — first and last point identical, same convention as
// `circlePolygon` (packages/domain/src/geo.ts) and terra-draw's own rectangle
// output.
export function perimeterToRectangleRing(perimeter: OperationPerimeter): [number, number][] {
	const { west, south, east, north } = perimeter
	return [
		[west, south],
		[east, south],
		[east, north],
		[west, north],
		[west, south],
	]
}

// The inverse: the bounding box of a ring's own coordinates, not an assumption
// that the ring is already axis-aligned — a rectangle dragged by its corners
// through terra-draw's select mode stays a rectangle in practice, but reading
// the min/max of every vertex rather than trusting point order/count is what
// makes this tolerant of that (and of terra-draw's ring closing convention,
// where the first vertex repeats last). Null for a ring with no vertices at
// all — nothing to derive a Périmètre from.
export function ringToPerimeter(
	ring: ReadonlyArray<readonly [number, number]>,
): OperationPerimeter | null {
	if (ring.length === 0) return null
	let west = ring[0][0]
	let east = ring[0][0]
	let south = ring[0][1]
	let north = ring[0][1]
	for (const [lon, lat] of ring) {
		west = Math.min(west, lon)
		east = Math.max(east, lon)
		south = Math.min(south, lat)
		north = Math.max(north, lat)
	}
	return { west, south, east, north }
}
