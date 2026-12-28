import type { AssetTypeProfile, RouteGeometry, RouteStep } from '@faufil/domain'
import { routeGeometrySchema, slopeAdjustedDurationSeconds } from '@faufil/domain'

import { climbBetween, parseAmount, parseOrsSteps, splitElevation } from './ors-response'

// One leg of an ORS answer through several points.
export interface RouteViaLeg {
	geometry: RouteGeometry
	durationSeconds: number | null
	distanceMeters: number | null
	// Null when ORS had no relief.
	ascentMeters: number | null
	// Indices counted from the start of this leg's geometry.
	steps: RouteStep[]
}

interface OrsBody {
	features?: {
		geometry?: unknown
		properties?: {
			segments?: { duration?: unknown; distance?: unknown; steps?: unknown }[]
			way_points?: unknown
		}
	}[]
}

// Splits ORS's answer for `pointCount` points into one leg per consecutive pair. Null when
// the answer can't be read.
export function splitIntoLegs(
	body: unknown,
	profile: AssetTypeProfile,
	pointCount: number,
): RouteViaLeg[] | null {
	const feature = (body as OrsBody | null)?.features?.[0]
	const { geometry: flat, elevations } = splitElevation(feature?.geometry)
	const geometry = routeGeometrySchema.safeParse(flat)
	// `way_points` holds, for each requested point, its index in the geometry.
	const wayPoints = feature?.properties?.way_points
	if (!geometry.success || !Array.isArray(wayPoints) || wayPoints.length !== pointCount) {
		return null
	}

	const legs: RouteViaLeg[] = []
	for (let index = 0; index < pointCount - 1; index++) {
		const [from, to] = [Number(wayPoints[index]), Number(wayPoints[index + 1])]
		const coordinates = geometry.data.coordinates.slice(from, to + 1)
		// Two points snapped to the same spot leave a single coordinate.
		const [only] = coordinates
		if (coordinates.length === 1 && only) coordinates.push(only)
		const parsed = routeGeometrySchema.safeParse({ type: 'LineString', coordinates })
		if (!parsed.success) return null
		const segment = feature?.properties?.segments?.[index]
		// ORS's `ascent` covers the whole answer, never one leg: the climb is ours.
		const climb = climbBetween(elevations, from, to)
		legs.push({
			geometry: parsed.data,
			durationSeconds: slopeAdjustedDurationSeconds(profile, parseAmount(segment?.duration), climb),
			distanceMeters: parseAmount(segment?.distance),
			ascentMeters: climb?.ascentMeters ?? null,
			steps: parseOrsSteps(segment?.steps, from),
		})
	}
	return legs
}
