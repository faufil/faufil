import { buildCircleGeoJSON } from './circle-geojson'
import { haversineDistanceMeters } from './geo'

const center = { lat: 48.8566, lon: 2.3522 }

describe('buildCircleGeoJSON', () => {
	it('draws a single closed polygon centered on the given position', () => {
		const result = buildCircleGeoJSON(center, 25)

		expect(result.features).toHaveLength(1)
		const feature = result.features[0]
		expect(feature?.geometry.type).toBe('Polygon')
		const [ring] = (feature?.geometry as GeoJSON.Polygon).coordinates
		expect(ring?.[0]).toEqual(ring?.[ring.length - 1])
	})

	it('places every ring point at (approximately) the given radius from the center', () => {
		const radiusMeters = 40
		const result = buildCircleGeoJSON(center, radiusMeters)
		const [ring] = (result.features[0]?.geometry as GeoJSON.Polygon).coordinates

		for (const [lon, lat] of ring ?? []) {
			expect(haversineDistanceMeters(center, { lat, lon })).toBeCloseTo(radiusMeters, 0)
		}
	})

	it('scales the ring with the radius', () => {
		const small = buildCircleGeoJSON(center, 5)
		const large = buildCircleGeoJSON(center, 200)
		const [smallRing] = (small.features[0]?.geometry as GeoJSON.Polygon).coordinates
		const [largeRing] = (large.features[0]?.geometry as GeoJSON.Polygon).coordinates

		const firstSmall = smallRing?.[0]
		const firstLarge = largeRing?.[0]
		expect(firstSmall).toBeDefined()
		expect(firstLarge).toBeDefined()
		if (!firstSmall || !firstLarge) return
		expect(
			haversineDistanceMeters(center, { lat: firstLarge[1] ?? 0, lon: firstLarge[0] ?? 0 }),
		).toBeGreaterThan(
			haversineDistanceMeters(center, { lat: firstSmall[1] ?? 0, lon: firstSmall[0] ?? 0 }),
		)
	})

	it('draws nothing for a non-positive radius', () => {
		expect(buildCircleGeoJSON(center, 0).features).toHaveLength(0)
		expect(buildCircleGeoJSON(center, -5).features).toHaveLength(0)
	})
})
