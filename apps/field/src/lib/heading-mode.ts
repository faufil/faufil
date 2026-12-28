// heading-up mode fuses two heading sources by a speed threshold:
// above it, GPS course-over-ground (reliable in motion, already in the position
// pipeline's own LocationReading); below it, the phone's magnetometer, since a
// stationary GPS has no meaningful course.
//
// A single threshold made the active source flip-flop whenever speed
// oscillated around it (braking, a stop at a light, resuming on foot), each
// flip re-triggering a full bearing jump on top of each source's own noise —
// this, together with pushing every raw reading straight to the map's bearing
// with no smoothing (see `smoothBearing` below), is what made heading-up
// rotation look "saccadée" on a real mixed vehicle/pedestrian trip. Two
// thresholds instead, with a gap between them (hysteresis): once GPS course
// takes over it stays in charge until speed drops meaningfully below where it
// took over, and vice versa. ~1 m/s / ~0.5 m/s to start, same "first-pass
// default, tunable after real-world testing" precedent as the original single
// threshold (MapScreen's own DEVIATION_THRESHOLD_METERS).
export const HEADING_UP_SPEED_ENTER_GPS_MS = 1
export const HEADING_UP_SPEED_EXIT_GPS_MS = 0.5

export type HeadingSource = 'gps' | 'magnetometer'

export interface HeadingSources {
	speed: number | null
	gpsHeading: number | null
	magnetometerHeading: number | null
}

// `previousSource` is whichever source the last resolution actually picked —
// `null` the first time (nothing to be hysteretic about yet), which resolves
// like the original single-threshold behavior did.
export function resolveHeadingSource(
	{ speed, gpsHeading }: Pick<HeadingSources, 'speed' | 'gpsHeading'>,
	previousSource: HeadingSource | null,
): HeadingSource {
	if (speed === null || gpsHeading === null) {
		return 'magnetometer'
	}
	const threshold =
		previousSource === 'gps' ? HEADING_UP_SPEED_EXIT_GPS_MS : HEADING_UP_SPEED_ENTER_GPS_MS
	return speed >= threshold ? 'gps' : 'magnetometer'
}

// Picked once here so MapScreen doesn't duplicate the source check at each of
// its own call sites. Falls back to the magnetometer whenever GPS course
// isn't usable — below the speed threshold, or simply not known yet (no
// current LocationReading) — rather than showing no bearing at all.
export function resolveHeadingUpBearing(
	sources: HeadingSources,
	previousSource: HeadingSource | null = null,
): number | null {
	const source = resolveHeadingSource(sources, previousSource)
	return source === 'gps' ? sources.gpsHeading : sources.magnetometerHeading
}

// Closes only a fraction of the angular gap to `target` per call
// rather than snapping straight to it, so a rapid run of small readings (the
// magnetometer emits on every ~3° change) turns into a visually smooth sweep
// instead of a sequence of discrete jumps. Circular: takes the shortest way
// around the 0°/360° wrap-around rather than the raw numeric difference
// (350° -> 10° is a 20° step, not a 340° one). `previous === null` (nothing
// smoothed yet — screen just mounted, or heading-up mode just turned on)
// snaps straight to `target`: there's no prior direction to ease away from,
// and easing from an arbitrary 0 would itself look like a spurious jump.
// 0.3 is a first-pass default, tunable after real-world testing, same
// precedent as the speed thresholds above.
const BEARING_SMOOTHING_FACTOR = 0.3

export function smoothBearing(
	previous: number | null,
	target: number | null,
	factor: number = BEARING_SMOOTHING_FACTOR,
): number | null {
	if (target === null) {
		// Hold the last known bearing rather than snapping the map back to a
		// default — losing every heading source (rare: no GPS course and no
		// magnetometer reading) shouldn't itself look like a rotation.
		return previous
	}
	if (previous === null) {
		return target
	}
	const shortestDelta = ((((target - previous) % 360) + 540) % 360) - 180
	return (previous + shortestDelta * factor + 360) % 360
}
