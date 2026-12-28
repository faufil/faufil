import { z } from 'zod'

import type { AssetStatusCode } from './asset'
import type { AssetTypeProfile } from './asset-type'
import { haversineDistanceMeters } from './geo'
import { STALE_AFTER_MS } from './presence'
import { zoneGeometrySchema } from './zone'

// Position estimée: where a Moyen may be once its position stops being
// `fresh`. Display only (App Coordination); nothing here is ever stored or triggers anything.

// How long after the last position the estimate keeps going. The
// Organisation can change these; these are the values when it has not.
export const POSITION_ESTIMATE_DEFAULT_MINUTES: Record<AssetTypeProfile, number> = {
	vehicle: 60,
	heavy_vehicle: 60,
	nautical: 60,
	aerial: 60,
	pedestrian: 180,
}

// Below this, a last speed reads as "stopped" (GPS noise at rest), not as a direction of travel.
export const MIN_ESTIMATE_SPEED_MPS = 0.5

// A trip shorter than this gives an average speed dominated by the start-up.
export const MIN_AVERAGE_SPEED_TRIP_MS = 2 * 60_000

const NOT_ESTIMATED_STATUSES: ReadonlySet<AssetStatusCode> = new Set([
	'unavailable', // Pause: the person chose to cut their position
	'out_of_service',
])

export interface PositionEstimableInput {
	lastCapturedAt: Date
	profile: AssetTypeProfile
	// `null` for a custom status without a lifecycle code.
	statusCode: AssetStatusCode | null
	now: Date
	maxMinutesByProfile?: Record<AssetTypeProfile, number>
}

export function positionEstimateMaxMinutes(
	input: Pick<PositionEstimableInput, 'profile' | 'maxMinutesByProfile'>,
): number {
	return (input.maxMinutesByProfile ?? POSITION_ESTIMATE_DEFAULT_MINUTES)[input.profile]
}

export function isPositionEstimable(input: PositionEstimableInput): boolean {
	if (input.statusCode && NOT_ESTIMATED_STATUSES.has(input.statusCode)) return false
	const ageMs = input.now.getTime() - input.lastCapturedAt.getTime()
	return ageMs > STALE_AFTER_MS && ageMs <= positionEstimateMaxMinutes(input) * 60_000
}

// The isochrone is computed for a rounded-up duration, so one ORS answer serves every
// request until the next step: 5-minute steps up to 1 hour, 10-minute steps after,
// capped at the profile duration.
export function reachableAreaStepMinutes(ageMs: number, maxMinutes: number): number {
	const ageMinutes = ageMs / 60_000
	const step = ageMinutes <= 60 ? 5 : 10
	return Math.min(Math.ceil(ageMinutes / step) * step, maxMinutes)
}

// Without an isochrone, a circle of last speed × elapsed time.
export function reachableAreaCircleRadiusMeters(
	speedMps: number | null,
	ageMs: number,
): number | null {
	if (speedMps === null || speedMps < MIN_ESTIMATE_SPEED_MPS) return null
	return speedMps * (ageMs / 1000)
}

export interface TrailPoint {
	lat: number
	lon: number
	capturedAt: Date
}

// Distance of the Trace since the dispatch started, over the time up to the
// last position, stops included. `points` in any order.
export function averageSpeedMetersPerSecond(
	points: readonly TrailPoint[],
	startedAt: Date,
): number | null {
	const trip = points
		.filter((point) => point.capturedAt.getTime() >= startedAt.getTime())
		.sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime())
	const last = trip.at(-1)
	if (trip.length < 2 || !last) return null
	const elapsedMs = last.capturedAt.getTime() - startedAt.getTime()
	if (elapsedMs < MIN_AVERAGE_SPEED_TRIP_MS) return null
	let distance = 0
	for (let i = 1; i < trip.length; i++) {
		const from = trip[i - 1] as TrailPoint
		const to = trip[i] as TrailPoint
		distance += haversineDistanceMeters(from, to)
	}
	return distance / (elapsedMs / 1000)
}

export const reachableAreaResultSchema = z.discriminatedUnion('status', [
	z.object({
		status: z.literal('ok'),
		polygon: zoneGeometrySchema,
		// The rounded-up duration the polygon covers, not the exact age.
		minutes: z.number().int().positive(),
	}),
	z.object({ status: z.literal('circle'), radiusMeters: z.number().positive() }),
	z.object({ status: z.literal('none') }),
])
export type ReachableAreaResult = z.infer<typeof reachableAreaResultSchema>

export const averageSpeedSchema = z.object({
	assetId: z.string().uuid(),
	// m/s, same unit as a position's `speed`.
	speedMetersPerSecond: z.number().nonnegative().nullable(),
})
export type AverageSpeed = z.infer<typeof averageSpeedSchema>
