import { describe, expect, it } from 'vitest'

import { replayCsv } from './phone-replay-csv'
import {
	type ReplayViewPoint,
	SENDING_COLORS,
	bandSegments,
	buildTrackFeatures,
	formatReplayDuration,
	medianLagSeconds,
	nearestPointIndex,
	pointColor,
	trackingSessionInterval,
} from './phone-replay-view'

const t = (key: string, options?: Record<string, unknown>) =>
	`${key.split('.').pop()}${options ? JSON.stringify(options) : ''}`

const T0 = Date.UTC(2026, 11, 26, 8, 0, 0)

function point(offsetSeconds: number, overrides: Partial<ReplayViewPoint> = {}): ReplayViewPoint {
	return {
		lat: 45 + offsetSeconds / 100_000,
		lon: 6,
		accuracy: 8,
		speed: null,
		heading: null,
		batteryLevel: 90,
		capturedAt: T0 + offsetSeconds * 1000,
		receivedAt: T0 + offsetSeconds * 1000 + 2000,
		lagSeconds: 2,
		...overrides,
	}
}

describe('formatReplayDuration', () => {
	it('writes under a second as « moins de 1 s », never 0 s', () => {
		expect(formatReplayDuration(t, 0)).toBe('lessThanSecond')
		expect(formatReplayDuration(t, 0.4)).toBe('lessThanSecond')
	})

	it('escalates from seconds to minutes to hours, padding the smaller unit', () => {
		expect(formatReplayDuration(t, 42)).toBe('seconds{"s":42}')
		expect(formatReplayDuration(t, 185)).toBe('minutesSeconds{"m":3,"s":"05"}')
		expect(formatReplayDuration(t, 36 * 60)).toBe('minutes{"m":36}')
		expect(formatReplayDuration(t, 4 * 3600 + 10 * 60 + 12)).toBe('hours{"h":4,"m":"10"}')
	})
})

describe('trackingSessionInterval', () => {
	it('ends one second after the last point, so a one-point Suivi is a valid interval', () => {
		const at = new Date(T0).toISOString()
		const interval = trackingSessionInterval({ startedAt: at, endedAt: at })
		expect(new Date(interval.to).getTime() - new Date(interval.from).getTime()).toBe(1000)
	})
})

describe('bandSegments', () => {
	it('gives each band its share of the Suivi', () => {
		const start = new Date(T0)
		const middle = new Date(T0 + 30 * 60_000)
		const end = new Date(T0 + 40 * 60_000)
		expect(
			bandSegments(
				[
					{ kind: 'live', from: start, to: middle },
					{ kind: 'none', from: middle, to: end },
				],
				start.toISOString(),
				end.toISOString(),
			),
		).toEqual([
			{ kind: 'live', widthPercent: 75 },
			{ kind: 'none', widthPercent: 25 },
		])
	})

	it('draws nothing for a Suivi of a single point', () => {
		expect(bandSegments([], new Date(T0), new Date(T0))).toEqual([])
	})
})

describe('medianLagSeconds', () => {
	it('is the middle lag, or the mean of the two middle ones', () => {
		expect(medianLagSeconds([])).toBeNull()
		expect(medianLagSeconds([point(0, { lagSeconds: 1 }), point(5, { lagSeconds: 900 })])).toBe(
			450.5,
		)
		expect(medianLagSeconds([1, 3, 600].map((lag, i) => point(i, { lagSeconds: lag })))).toBe(3)
	})
})

describe('nearestPointIndex', () => {
	const points = [point(0), point(10), point(100)]
	it('finds the point captured closest to the instant', () => {
		expect(nearestPointIndex(points, T0 - 5000)).toBe(0)
		expect(nearestPointIndex(points, T0 + 4000)).toBe(0)
		expect(nearestPointIndex(points, T0 + 6000)).toBe(1)
		expect(nearestPointIndex(points, T0 + 80_000)).toBe(2)
		expect(nearestPointIndex(points, T0 + 999_000)).toBe(2)
	})
})

describe('pointColor', () => {
	it('colours by sending, battery and accuracy, grey when the battery is unknown', () => {
		expect(pointColor('sending', point(0))).toBe(SENDING_COLORS.live)
		expect(pointColor('sending', point(0, { lagSeconds: 11 }))).toBe(SENDING_COLORS.late)
		expect(pointColor('battery', point(0, { batteryLevel: null }))).toBe('#8a8580')
		expect(pointColor('battery', point(0, { batteryLevel: 10 }))).not.toBe(
			pointColor('battery', point(0, { batteryLevel: 95 })),
		)
		expect(pointColor('accuracy', point(0, { accuracy: 120 }))).not.toBe(
			pointColor('accuracy', point(0, { accuracy: 5 })),
		)
	})
})

describe('buildTrackFeatures', () => {
	it('joins points of one colour into one line, and draws a gap of more than 3 min apart', () => {
		const points = [
			point(0),
			point(10),
			point(20, { lagSeconds: 600 }),
			point(30, { lagSeconds: 600 }),
			point(30 + 4 * 60),
		]
		const { features } = buildTrackFeatures(points, 'sending')
		expect(
			features.map((feature) => [feature.properties, feature.geometry.coordinates.length]),
		).toEqual([
			[{ color: SENDING_COLORS.live, gap: false }, 2],
			[{ color: SENDING_COLORS.late, gap: false }, 3],
			[{ color: SENDING_COLORS.none, gap: true }, 2],
		])
	})

	it('has nothing to draw with a single point', () => {
		expect(buildTrackFeatures([point(0)], 'sending').features).toEqual([])
	})
})

describe('replayCsv', () => {
	it('writes one header row, then one row per point in ISO time', () => {
		const csv = replayCsv([point(0)], ['a', 'b'])
		const [header, row] = csv.split('\r\n')
		expect(header).toBe('a,b')
		expect(row).toBe('2026-12-26T08:00:00.000Z,2026-12-26T08:00:02.000Z,2,45,6,8,,,90,,,,')
	})
})
