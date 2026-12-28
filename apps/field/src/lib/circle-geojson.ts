import { EARTH_RADIUS_METERS } from '@faufil/domain'

const CIRCLE_STEPS = 32

// Originally the GPS accuracy circle around the self-marker; now reused
// it unchanged for the POI arrival-zone circle (same "ground-radius circle
// around a point" shape, just a different center/radius/color upstream).
// Drawn as real polygon geometry (map units) rather than a pixel-based
// `circle-radius` paint expression: its ground radius then stays correct
// across zoom levels without a zoom-dependent meters→pixels conversion (same
// equirectangular approximation as haversineDistanceMeters, accurate enough
// at this scale — both use cases stay within a few hundred meters).
export function buildCircleGeoJSON(
	center: { lat: number; lon: number },
	radiusMeters: number,
): GeoJSON.FeatureCollection {
	if (radiusMeters <= 0) {
		return { type: 'FeatureCollection', features: [] }
	}

	const toRad = (deg: number) => (deg * Math.PI) / 180
	const toDeg = (rad: number) => (rad * 180) / Math.PI
	const latRad = toRad(center.lat)

	const ring: [number, number][] = []
	for (let i = 0; i <= CIRCLE_STEPS; i++) {
		const angle = (i / CIRCLE_STEPS) * 2 * Math.PI
		const dLat = (radiusMeters * Math.cos(angle)) / EARTH_RADIUS_METERS
		const dLon = (radiusMeters * Math.sin(angle)) / (EARTH_RADIUS_METERS * Math.cos(latRad))
		ring.push([center.lon + toDeg(dLon), center.lat + toDeg(dLat)])
	}

	return {
		type: 'FeatureCollection',
		features: [
			{
				type: 'Feature',
				geometry: { type: 'Polygon', coordinates: [ring] },
				properties: {},
			},
		],
	}
}
