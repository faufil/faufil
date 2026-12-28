import { z } from 'zod'

import type { AssetTypeProfile } from './asset-type'
import { POSITION_ESTIMATE_DEFAULT_MINUTES } from './position-estimate'

// The Organisation that owns an Operation sets how long its
// Position estimée lasts. `null` = the default. The bounds are ORS's default limits
// (Conséquences), checked here only: the columns are plain integers.
export const POSITION_ESTIMATE_MINUTES_BOUNDS = {
	vehicle: { min: 5, max: 60 },
	pedestrian: { min: 5, max: 300 },
} as const

const { vehicle, pedestrian } = POSITION_ESTIMATE_MINUTES_BOUNDS

export const positionEstimatePolicySchema = z.object({
	estimateVehicleMinutes: z.number().int().min(vehicle.min).max(vehicle.max).nullable(),
	estimatePedestrianMinutes: z.number().int().min(pedestrian.min).max(pedestrian.max).nullable(),
})
export type PositionEstimatePolicy = z.infer<typeof positionEstimatePolicySchema>

// Admin-only write, both values sent together.
export const updatePositionEstimatePolicyInputSchema = positionEstimatePolicySchema.extend({
	id: z.string().uuid(),
})
export type UpdatePositionEstimatePolicyInput = z.infer<
	typeof updatePositionEstimatePolicyInputSchema
>

// The durations that apply to one Operation, defaults filled in.
export const positionEstimateMinutesSchema = z.object({
	vehicleMinutes: z.number().int().positive(),
	pedestrianMinutes: z.number().int().positive(),
})
export type PositionEstimateMinutes = z.infer<typeof positionEstimateMinutesSchema>

// No owning Organisation, or one that never changed them: the defaults.
export function resolvePositionEstimateMinutes(
	policy: PositionEstimatePolicy | null | undefined,
): PositionEstimateMinutes {
	return {
		vehicleMinutes: policy?.estimateVehicleMinutes ?? POSITION_ESTIMATE_DEFAULT_MINUTES.vehicle,
		pedestrianMinutes:
			policy?.estimatePedestrianMinutes ?? POSITION_ESTIMATE_DEFAULT_MINUTES.pedestrian,
	}
}

// Boats and drones follow the vehicles' duration.
export function positionEstimateMinutesByProfile(
	minutes: PositionEstimateMinutes,
): Record<AssetTypeProfile, number> {
	const { vehicleMinutes, pedestrianMinutes } = minutes
	return {
		vehicle: vehicleMinutes,
		heavy_vehicle: vehicleMinutes,
		nautical: vehicleMinutes,
		aerial: vehicleMinutes,
		pedestrian: pedestrianMinutes,
	}
}
