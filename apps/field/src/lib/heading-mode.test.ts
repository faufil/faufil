import {
	HEADING_UP_SPEED_ENTER_GPS_MS,
	HEADING_UP_SPEED_EXIT_GPS_MS,
	resolveHeadingSource,
	resolveHeadingUpBearing,
	smoothBearing,
} from './heading-mode'

describe('resolveHeadingUpBearing', () => {
	it('uses GPS course when moving at or above the speed threshold', () => {
		const bearing = resolveHeadingUpBearing({
			speed: HEADING_UP_SPEED_ENTER_GPS_MS,
			gpsHeading: 90,
			magnetometerHeading: 180,
		})

		expect(bearing).toBe(90)
	})

	it('falls back to the magnetometer when stopped, below the speed threshold', () => {
		const bearing = resolveHeadingUpBearing({
			speed: 0.2,
			gpsHeading: 90,
			magnetometerHeading: 180,
		})

		expect(bearing).toBe(180)
	})

	it('falls back to the magnetometer when speed is unknown', () => {
		const bearing = resolveHeadingUpBearing({
			speed: null,
			gpsHeading: 90,
			magnetometerHeading: 180,
		})

		expect(bearing).toBe(180)
	})

	it('falls back to the magnetometer when moving but GPS course is unknown', () => {
		const bearing = resolveHeadingUpBearing({
			speed: 5,
			gpsHeading: null,
			magnetometerHeading: 180,
		})

		expect(bearing).toBe(180)
	})

	it('returns null when neither source is available', () => {
		const bearing = resolveHeadingUpBearing({
			speed: 5,
			gpsHeading: null,
			magnetometerHeading: null,
		})

		expect(bearing).toBeNull()
	})
})

// A single threshold made the active source flip-flop around it; these
// pin down the hysteresis band that replaces it.
describe('resolveHeadingSource hysteresis', () => {
	it('picks GPS once speed reaches the enter threshold, with no prior source', () => {
		const source = resolveHeadingSource(
			{ speed: HEADING_UP_SPEED_ENTER_GPS_MS, gpsHeading: 90 },
			null,
		)

		expect(source).toBe('gps')
	})

	it('stays on magnetometer just below the enter threshold, with no prior source', () => {
		const source = resolveHeadingSource(
			{ speed: HEADING_UP_SPEED_ENTER_GPS_MS - 0.1, gpsHeading: 90 },
			null,
		)

		expect(source).toBe('magnetometer')
	})

	it('keeps GPS in the hysteresis band between exit and enter thresholds once already on GPS', () => {
		const midBandSpeed = (HEADING_UP_SPEED_ENTER_GPS_MS + HEADING_UP_SPEED_EXIT_GPS_MS) / 2
		const source = resolveHeadingSource({ speed: midBandSpeed, gpsHeading: 90 }, 'gps')

		expect(source).toBe('gps')
	})

	it('does not re-arm GPS in the hysteresis band when the previous source was the magnetometer', () => {
		const midBandSpeed = (HEADING_UP_SPEED_ENTER_GPS_MS + HEADING_UP_SPEED_EXIT_GPS_MS) / 2
		const source = resolveHeadingSource({ speed: midBandSpeed, gpsHeading: 90 }, 'magnetometer')

		expect(source).toBe('magnetometer')
	})

	it('falls back to the magnetometer once speed drops below the exit threshold, even coming from GPS', () => {
		const source = resolveHeadingSource(
			{ speed: HEADING_UP_SPEED_EXIT_GPS_MS - 0.1, gpsHeading: 90 },
			'gps',
		)

		expect(source).toBe('magnetometer')
	})

	it('stays on the magnetometer regardless of speed when GPS course is unknown', () => {
		const source = resolveHeadingSource({ speed: 10, gpsHeading: null }, 'gps')

		expect(source).toBe('magnetometer')
	})
})

// The map's own bearing should ease toward a new reading rather than
// snap to it, so a run of small magnetometer/GPS updates reads as a smooth
// sweep instead of a jump per reading.
describe('smoothBearing', () => {
	it('snaps straight to the target on the first resolution (nothing to ease from yet)', () => {
		expect(smoothBearing(null, 120)).toBe(120)
	})

	it('holds the last known bearing when the target becomes unavailable', () => {
		expect(smoothBearing(120, null)).toBe(120)
	})

	it('returns null when neither a previous nor a target bearing exists', () => {
		expect(smoothBearing(null, null)).toBeNull()
	})

	it('moves only partway toward the target rather than snapping to it', () => {
		const next = smoothBearing(0, 90, 0.3)

		expect(next).toBeCloseTo(27, 5)
		expect(next).toBeGreaterThan(0)
		expect(next).toBeLessThan(90)
	})

	it('converges to the target over repeated calls', () => {
		let bearing: number | null = 0
		for (let i = 0; i < 50; i++) {
			bearing = smoothBearing(bearing, 90, 0.3)
		}

		expect(bearing).toBeCloseTo(90, 5)
	})

	it('takes the shortest way around the 0/360 wrap-around instead of the long way', () => {
		// 350 -> 10 is a 20° step through 0/360, not a 340° step backward.
		const next = smoothBearing(350, 10, 0.5)

		expect(next).toBeCloseTo(0, 5)
	})
})
