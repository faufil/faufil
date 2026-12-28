// The wizard's own parsing logic, pure and DOM-free so it's
// unit-testable here: given an already-parsed GeoJSON FeatureCollection (KML is
// converted to GeoJSON client-side first, via `@tmcw/togeojson` + the browser's
// own `DOMParser` — neither available in this package, see
// apps/command/src/lib/import-file.ts for that glue), split its features by
// geometry kind, resolve each one's display name, and list the point features'
// candidate attributes for the wizard's attribute→POI Type mapping step (design
// 3d). The server never sees the source file — only the result of this pass,
// already resolved to POI/Zone candidates (see `import-batch.ts`).

// A minimal GeoJSON shape — just enough of the spec this parsing needs, not a
// full RFC 7946 type (same "minimal shape check" precedent as
// `zoneGeometrySchema` in zone.ts).
export interface GeoJsonFeature {
	type: 'Feature'
	properties: Record<string, unknown> | null
	geometry: { type: string; coordinates: unknown } | null
}
export interface GeoJsonFeatureCollection {
	type: 'FeatureCollection'
	features: GeoJsonFeature[]
}

export interface ParsedPointFeature {
	name: string
	lat: number
	lon: number
	properties: Record<string, unknown>
}

export interface ParsedPolygonFeature {
	name: string
	geometry: { type: 'Polygon'; coordinates: [number, number][][] }
}

export interface SplitFeatures {
	points: ParsedPointFeature[]
	polygons: ParsedPolygonFeature[]
	// Any feature whose geometry isn't Point or Polygon (LineString,
	// MultiPoint, MultiPolygon, GeometryCollection…) — the issue's own "les
	// lignes ignorées sont annoncées" requirement (design 3c), never silently
	// dropped.
	unsupportedCount: number
}

// The source file's own properties.name/Name/title, in that order (the three
// spellings real-world GeoJSON/KML exports actually use) — falling back to a
// numbered placeholder ("Point 3") only when none is present, per the issue's
// own "le nom de chaque objet vient des propriétés du feature (name/Name/
// title, sinon un nom numéroté)".
export function resolveFeatureName(
	properties: Record<string, unknown> | null | undefined,
	fallbackIndex: number,
	fallbackLabel: string,
): string {
	const candidate = properties?.name ?? properties?.Name ?? properties?.title
	if (typeof candidate === 'string' && candidate.trim().length > 0) return candidate
	return `${fallbackLabel} ${fallbackIndex + 1}`
}

export function splitFeaturesByGeometry(
	featureCollection: GeoJsonFeatureCollection,
): SplitFeatures {
	const points: ParsedPointFeature[] = []
	const polygons: ParsedPolygonFeature[] = []
	let unsupportedCount = 0
	let pointIndex = 0
	let polygonIndex = 0

	for (const feature of featureCollection.features) {
		const geometry = feature.geometry
		if (!geometry) {
			unsupportedCount++
			continue
		}
		if (geometry.type === 'Point') {
			const coordinates = geometry.coordinates as [number, number]
			points.push({
				name: resolveFeatureName(feature.properties, pointIndex, 'Point'),
				lon: coordinates[0],
				lat: coordinates[1],
				properties: feature.properties ?? {},
			})
			pointIndex++
			continue
		}
		if (geometry.type === 'Polygon') {
			polygons.push({
				name: resolveFeatureName(feature.properties, polygonIndex, 'Secteur'),
				geometry: {
					type: 'Polygon',
					coordinates: geometry.coordinates as [number, number][][],
				},
			})
			polygonIndex++
			continue
		}
		unsupportedCount++
	}

	return { points, polygons, unsupportedCount }
}

// The wizard's step 3 attribute picker (design 3d: "type_pei · 3 valeurs") —
// candidate attribute keys are those present, as a plain string, on at least
// one point feature. Sorted by how many distinct values they carry (fewer is a
// better categorical candidate — a free-text `description` field with 180
// distinct values is never what an operator wants to map from).
export function listCandidateAttributeKeys(points: ParsedPointFeature[]): string[] {
	const valuesByKey = new Map<string, Set<string>>()
	for (const point of points) {
		for (const [key, value] of Object.entries(point.properties)) {
			if (typeof value !== 'string' && typeof value !== 'number') continue
			const set = valuesByKey.get(key) ?? new Set<string>()
			set.add(String(value))
			valuesByKey.set(key, set)
		}
	}
	return [...valuesByKey.entries()].sort((a, b) => a[1].size - b[1].size).map(([key]) => key)
}

// The distinct values a chosen attribute carries across every point feature,
// each with its own occurrence count (design 3d's "PI · 180 objets") — what the
// wizard renders one mapping row per.
export function countAttributeValues(
	points: ParsedPointFeature[],
	attributeKey: string,
): Array<{ value: string; count: number }> {
	const counts = new Map<string, number>()
	for (const point of points) {
		const raw = point.properties[attributeKey]
		if (typeof raw !== 'string' && typeof raw !== 'number') continue
		const value = String(raw)
		counts.set(value, (counts.get(value) ?? 0) + 1)
	}
	return [...counts.entries()]
		.sort((a, b) => b[1] - a[1])
		.map(([value, count]) => ({ value, count }))
}
