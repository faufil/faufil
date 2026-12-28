import {
	type GeoPoint,
	type OperationPerimeter,
	computeMapFraming,
	spawnFakeTrackersInputSchema,
} from '@faufil/domain'

// Where the fake Moyens land when nobody moves the centre: the middle of the
// Opération's Périmètre, else of its POI, so they show up in its own area. Null when it has
// neither; the caller then picks its own fallback.
export function defaultSpawnCenter({
	perimeter,
	points,
}: {
	perimeter: OperationPerimeter | null | undefined
	points: GeoPoint[]
}): GeoPoint | null {
	if (perimeter) {
		return {
			lat: (perimeter.south + perimeter.north) / 2,
			lon: (perimeter.west + perimeter.east) / 2,
		}
	}
	const framing = computeMapFraming(points)
	if (framing.kind === 'point') return framing.center
	if (framing.kind === 'bounds') {
		return {
			lat: (framing.sw.lat + framing.ne.lat) / 2,
			lon: (framing.sw.lon + framing.ne.lon) / 2,
		}
	}
	return null
}

const radiusSchema = spawnFakeTrackersInputSchema.shape.radiusMeters

// `tracker.spawnFakes`' own default radius, as the field starts.
export const DEFAULT_SPAWN_RADIUS = String(radiusSchema.parse(undefined))

// The radius in metres, or null outside `tracker.spawnFakes`' bounds. An empty field is
// refused, not taken as the default.
export function parseSpawnRadius(draft: string): number | null {
	if (draft.trim() === '') return null
	const parsed = radiusSchema.removeDefault().safeParse(Number(draft))
	return parsed.success ? parsed.data : null
}
