// The magnetometer/compass heading source for heading-up mode's
// fallback below the GPS-course speed threshold (see lib/heading-mode.ts),
// and for the self-marker's directional triangle in
// every mode, including north-up. `enabled` gates the subscription: the self
// marker passes the foreground state, so the sensor stops in the
// background, where each reading would only queue a render nobody sees.
// Disabling keeps the last heading: leaving the foreground must not move the
// camera or the marker one last time.

import { useEffect, useState } from 'react'

import CompassHeading from '../lib/compass-heading'

// Degrees of change between updates before the native side emits a new
// reading — matches the library's own README example, not derived from any
// design spec value.
const DEGREE_UPDATE_RATE = 3

export function useCompassHeading(enabled: boolean): number | null {
	const [heading, setHeading] = useState<number | null>(null)

	useEffect(() => {
		if (!enabled) return

		// A reading the native side had already queued when `stop()` ran is dropped.
		let stopped = false
		CompassHeading.start(DEGREE_UPDATE_RATE, (reading) => {
			if (!stopped) setHeading(reading.heading)
		})
		return () => {
			stopped = true
			CompassHeading.stop()
		}
	}, [enabled])

	return heading
}
