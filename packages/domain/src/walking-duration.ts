import type { AssetTypeProfile } from './asset-type'

// ORS walks at 5 km/h whatever the slope. Faufil keeps ORS's flat time and
// adds the slope the way hiking signposts do: 300 m of climb or 500 m of descent per hour,
// then the larger of the two times plus half the smaller.

const ASCENT_METERS_PER_HOUR = 300
const DESCENT_METERS_PER_HOUR = 500
// A change smaller than this is elevation noise, not climbing.
const ELEVATION_NOISE_METERS = 5

export interface Climb {
	ascentMeters: number
	descentMeters: number
}

// The climb and descent along a run of elevations, counting a change only once it reaches
// 5 m from the last counted altitude. Fewer than two points: no climb.
export function climbAlong(elevations: number[]): Climb {
	let ascentMeters = 0
	let descentMeters = 0
	let [reference] = elevations
	for (const elevation of elevations) {
		if (reference === undefined) break
		const change = elevation - reference
		if (Math.abs(change) < ELEVATION_NOISE_METERS) continue
		if (change > 0) ascentMeters += change
		else descentMeters -= change
		reference = elevation
	}
	return { ascentMeters, descentMeters }
}

// ORS answers 0.0 for every altitude when no relief was loaded: the climb is then unknown.
export function hasKnownElevation(elevations: number[]): boolean {
	return elevations.some((elevation) => elevation !== 0)
}

// The walking time of a trip ORS timed on the flat. `climb` null (unknown relief) keeps ORS's
// time, and only `pedestrian` is corrected: a vehicle's time never depends on this.
export function slopeAdjustedDurationSeconds(
	profile: AssetTypeProfile,
	flatSeconds: number | null,
	climb: Climb | null,
): number | null {
	if (flatSeconds === null || climb === null || profile !== 'pedestrian') return flatSeconds
	const slopeSeconds =
		(climb.ascentMeters / ASCENT_METERS_PER_HOUR + climb.descentMeters / DESCENT_METERS_PER_HOUR) *
		3_600
	const longer = Math.max(flatSeconds, slopeSeconds)
	const shorter = Math.min(flatSeconds, slopeSeconds)
	return longer + shorter / 2
}
