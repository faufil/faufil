import { type OperationPerimeter, haversineDistanceMeters } from '@faufil/domain'

// The rectangles behind « Voir la zone »: the part of the Périmètre the
// Pack does not cover, how far the person is from the zone, and the GeoJSON MapLibre draws.

export type Bounds = OperationPerimeter

function intersection(a: Bounds, b: Bounds): Bounds | null {
	const west = Math.max(a.west, b.west)
	const east = Math.min(a.east, b.east)
	const south = Math.max(a.south, b.south)
	const north = Math.min(a.north, b.north)
	return west < east && south < north ? { west, south, east, north } : null
}

/** The parts of `area` outside `covered`, as up to four rectangles (none if it's inside). */
export function uncoveredParts(area: Bounds, covered: Bounds): Bounds[] {
	const inner = intersection(area, covered)
	if (!inner) return [area]
	const parts: Bounds[] = [
		// Full-height strips west and east, then what's left north and south of `inner`.
		{ west: area.west, south: area.south, east: inner.west, north: area.north },
		{ west: inner.east, south: area.south, east: area.east, north: area.north },
		{ west: inner.west, south: area.south, east: inner.east, north: inner.south },
		{ west: inner.west, south: inner.north, east: inner.east, north: area.north },
	]
	return parts.filter((part) => part.west < part.east && part.south < part.north)
}

/** The smallest rectangle holding every one given. */
export function boundsUnion(first: Bounds, ...rest: Bounds[]): Bounds {
	return rest.reduce(
		(acc, b) => ({
			west: Math.min(acc.west, b.west),
			south: Math.min(acc.south, b.south),
			east: Math.max(acc.east, b.east),
			north: Math.max(acc.north, b.north),
		}),
		first,
	)
}

// Under the GPS accuracy of a phone: standing on the edge counts as inside.
const INSIDE_TOLERANCE_METERS = 50

/** Metres from the point to the nearest edge of `bounds`, 0 when it's inside. */
export function distanceToBoundsMeters(
	point: { lat: number; lon: number },
	bounds: Bounds,
): number {
	const nearest = {
		lat: Math.min(Math.max(point.lat, bounds.south), bounds.north),
		lon: Math.min(Math.max(point.lon, bounds.west), bounds.east),
	}
	const meters = haversineDistanceMeters(point, nearest)
	return meters < INSIDE_TOLERANCE_METERS ? 0 : meters
}

function ring(b: Bounds): GeoJSON.Position[] {
	return [
		[b.west, b.south],
		[b.east, b.south],
		[b.east, b.north],
		[b.west, b.north],
		[b.west, b.south],
	]
}

function polygon(rings: GeoJSON.Position[][]): GeoJSON.Feature<GeoJSON.Polygon> {
	return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: rings } }
}

function collection(features: GeoJSON.Feature[]): GeoJSON.FeatureCollection {
	return { type: 'FeatureCollection', features }
}

// Web Mercator stops at ±85.05°: the veil's outer ring covers the whole drawable world.
const WORLD: Bounds = { west: -180, south: -85, east: 180, north: 85 }

export interface OfflineZoneGeoJSON {
	// Everything outside the zone and its missing part, darkened.
	veil: GeoJSON.FeatureCollection
	frame: GeoJSON.FeatureCollection
	missing: GeoJSON.FeatureCollection
	// The Périmètre's outline, drawn only when part of it is missing.
	perimeterOutline: GeoJSON.FeatureCollection
}

export function offlineZoneGeoJSON(
	bounds: Bounds,
	missing: Bounds[],
	perimeter: Bounds | null,
): OfflineZoneGeoJSON {
	const shown = boundsUnion(bounds, ...missing)
	return {
		veil: collection([polygon([ring(WORLD), ring(shown).reverse()])]),
		frame: collection([polygon([ring(bounds)])]),
		missing: collection(missing.map((part) => polygon([ring(part)]))),
		perimeterOutline: collection(
			missing.length > 0 && perimeter ? [polygon([ring(perimeter)])] : [],
		),
	}
}
