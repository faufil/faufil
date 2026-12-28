// The Forme of a dispersed crew, the line or polygon that joins the
// places of each person. Pure: the layer (crew-shape-layer.tsx) draws what this returns.
type LonLat = [number, number]

export interface CrewShapeOutline {
	kind: 'line' | 'polygon'
	coordinates: Array<LonLat>
}

const METERS_PER_DEGREE = 111_320
// Twice the area of a triangle, in m², below which three places count as aligned: GPS
// noise must not turn a line into a sliver of polygon.
const ALIGNED_MAX_SQUARE_METERS = 1

// > 0 when o → a → b turns left, in metres, a degree of longitude shortened by the
// latitude, so that the hull is the one seen on the map.
function cross(o: LonLat, a: LonLat, b: LonLat, lonScale: number): number {
	const x = (point: LonLat) => (point[0] - o[0]) * lonScale * METERS_PER_DEGREE
	const y = (point: LonLat) => (point[1] - o[1]) * METERS_PER_DEGREE
	return x(a) * y(b) - y(a) * x(b)
}

// Andrew's monotone chain. Aligned points are dropped, so three people in a row give
// their two ends.
function convexHull(points: ReadonlyArray<LonLat>, lonScale: number): Array<LonLat> {
	const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
	const half = (input: ReadonlyArray<LonLat>) => {
		const chain: Array<LonLat> = []
		for (const point of input) {
			while (
				chain.length >= 2 &&
				cross(chain[chain.length - 2], chain[chain.length - 1], point, lonScale) <=
					ALIGNED_MAX_SQUARE_METERS
			) {
				chain.pop()
			}
			chain.push(point)
		}
		chain.pop()
		return chain
	}
	return [...half(sorted), ...half([...sorted].reverse())]
}

// A trait at two, the convex hull beyond. Null when every place is the same point.
export function crewShapeOutline(
	places: ReadonlyArray<{ lat: number; lon: number }>,
): CrewShapeOutline | null {
	if (places.length < 2) return null
	const meanLat = places.reduce((sum, place) => sum + place.lat, 0) / places.length
	const lonScale = Math.cos((meanLat * Math.PI) / 180)
	const distinct = new Map(places.map((place) => [`${place.lon},${place.lat}`, place]))
	if (distinct.size < 2) return null
	const hull = convexHull(
		[...distinct.values()].map((place): LonLat => [place.lon, place.lat]),
		lonScale,
	)
	if (hull.length < 2) return null
	if (hull.length === 2) return { kind: 'line', coordinates: hull }
	return { kind: 'polygon', coordinates: [...hull, hull[0]] }
}

export interface CrewShapeInput {
	assetId: string
	places: ReadonlyArray<{ lat: number; lon: number }>
	color: string
	faded: boolean
}

export type CrewShapeProperties = { assetId: string; color: string; faded: boolean }

export function buildCrewShapesGeoJSON(
	shapes: ReadonlyArray<CrewShapeInput>,
): GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.LineString, CrewShapeProperties> {
	const features: Array<
		GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.LineString, CrewShapeProperties>
	> = []
	for (const { assetId, places, color, faded } of shapes) {
		const outline = crewShapeOutline(places)
		if (!outline) continue
		features.push({
			type: 'Feature',
			properties: { assetId, color, faded },
			geometry:
				outline.kind === 'line'
					? { type: 'LineString', coordinates: outline.coordinates }
					: { type: 'Polygon', coordinates: [outline.coordinates] },
		})
	}
	return { type: 'FeatureCollection', features }
}

// The south-west and north-east corners around every place, for « Centrer ».
export function crewPlacesBounds(
	places: ReadonlyArray<{ lat: number; lon: number }>,
): [LonLat, LonLat] | null {
	if (places.length === 0) return null
	const lons = places.map((place) => place.lon)
	const lats = places.map((place) => place.lat)
	return [
		[Math.min(...lons), Math.min(...lats)],
		[Math.max(...lons), Math.max(...lats)],
	]
}
