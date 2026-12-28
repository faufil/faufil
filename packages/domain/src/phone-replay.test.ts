import { describe, expect, it } from 'vitest'

import {
	type ReplayPoint,
	batteryLossPerHour,
	buildReplayBands,
	lagSeconds,
	samplePoints,
	splitIntoTrackingSessions,
	summarizeTrackingSession,
} from './phone-replay'

// Données inventées : un téléphone qui envoie une position par minute.
const T0 = Date.parse('2026-03-14T08:00:00Z')
const MIN = 60_000
const HOUR = 3_600_000

function point(atMs: number, lagMs = 2_000, batteryLevel: number | null = null): ReplayPoint {
	return { capturedAt: new Date(atMs), receivedAt: new Date(atMs + lagMs), batteryLevel }
}

function everyMinute(fromMs: number, count: number, lagMs = 2_000): ReplayPoint[] {
	return Array.from({ length: count }, (_, i) => point(fromMs + i * MIN, lagMs))
}

describe('splitIntoTrackingSessions', () => {
	it('keeps one Suivi across 1 h 59 of silence', () => {
		const points = [point(T0), point(T0 + 2 * HOUR - MIN)]
		expect(splitIntoTrackingSessions(points)).toHaveLength(1)
	})

	it('cuts after 2 h 01 of silence', () => {
		const points = [point(T0), point(T0 + 2 * HOUR + MIN)]
		expect(splitIntoTrackingSessions(points)).toEqual([[points[0]], [points[1]]])
	})

	it('does not cut at midnight', () => {
		const start = Date.parse('2026-03-14T23:30:00Z')
		expect(splitIntoTrackingSessions(everyMinute(start, 60))).toHaveLength(1)
	})

	it('cuts 25 hours in a row into a 24-hour Suivi and the rest', () => {
		const points = everyMinute(T0, 25 * 60)
		const sessions = splitIntoTrackingSessions(points)
		expect(sessions.map((s) => s.length)).toEqual([24 * 60, 60])
		const first = sessions[0] as ReplayPoint[]
		expect((first[first.length - 1] as ReplayPoint).capturedAt.getTime() - T0).toBeLessThan(
			24 * HOUR,
		)
	})

	it('keeps one Suivi when the person changes Asset', () => {
		// Le découpage ne regarde que l'heure : un changement de Moyen n'y apparaît pas.
		const points = [
			{ ...point(T0), assetId: 'a' },
			{ ...point(T0 + MIN), assetId: 'b' },
		]
		expect(splitIntoTrackingSessions(points)).toHaveLength(1)
	})

	it('makes a Suivi of a single position', () => {
		const only = point(T0)
		expect(splitIntoTrackingSessions([only])).toEqual([[only]])
		const summary = summarizeTrackingSession([only], [])
		expect(summary).toMatchObject({ pointCount: 1, liveShare: 1, silentSeconds: 0, bands: [] })
		expect(summary.startedAt).toEqual(summary.endedAt)
	})

	it('returns nothing without positions', () => {
		expect(splitIntoTrackingSessions([])).toEqual([])
	})
})

describe('lagSeconds', () => {
	it('is 0, never negative, when capture is after reception', () => {
		expect(lagSeconds({ capturedAt: new Date(T0 + 5_000), receivedAt: new Date(T0) })).toBe(0)
	})
})

describe('summarizeTrackingSession', () => {
	it('counts live share, longest lag and silent time', () => {
		const points = [
			point(T0),
			point(T0 + MIN, 90_000),
			// 10 minutes sans point
			point(T0 + 11 * MIN),
			point(T0 + 12 * MIN),
		]
		const summary = summarizeTrackingSession(points, [])
		expect(summary.liveShare).toBe(0.75)
		expect(summary.longestLagSeconds).toBe(90)
		expect(summary.silentSeconds).toBe(600)
		expect(summary.bands.map((b) => b.kind)).toEqual(['late', 'none', 'live'])
	})

	it('does not count a gap covered by a Pause as silent', () => {
		const points = [point(T0), point(T0 + 30 * MIN)]
		const pauses = [{ start: new Date(T0 + MIN), end: new Date(T0 + 29 * MIN) }]
		const summary = summarizeTrackingSession(points, pauses)
		expect(summary.silentSeconds).toBe(0)
		expect(summary.bands.map((b) => b.kind)).toEqual(['paused'])
	})

	it('counts the part of a gap the Pause does not cover', () => {
		const points = [point(T0), point(T0 + 30 * MIN)]
		const pauses = [{ start: new Date(T0 + 20 * MIN), end: null }]
		expect(summarizeTrackingSession(points, pauses).silentSeconds).toBe(20 * 60)
	})
})

describe('buildReplayBands', () => {
	it('merges neighbours of the same kind', () => {
		const bands = buildReplayBands(everyMinute(T0, 10), [])
		expect(bands).toEqual([{ kind: 'live', from: new Date(T0), to: new Date(T0 + 9 * MIN) }])
	})
})

describe('batteryLossPerHour', () => {
	it('counts only the drops, not the battery coming back while charging', () => {
		const points = [
			point(T0, 0, 80),
			point(T0 + HOUR, 0, 70),
			point(T0 + 2 * HOUR, 0, 90), // en charge
			point(T0 + 4 * HOUR, 0, 82),
		]
		expect(batteryLossPerHour(points)).toBe((10 + 8) / 4)
	})

	it('is null without two readings', () => {
		expect(batteryLossPerHour([point(T0, 0, 50), point(T0 + MIN)])).toBeNull()
	})
})

describe('samplePoints', () => {
	it('keeps everything under the limit', () => {
		expect(samplePoints([1, 2, 3], 3)).toEqual({ points: [1, 2, 3], every: 1 })
	})

	it('keeps one point in N above it', () => {
		const sampled = samplePoints(
			Array.from({ length: 50_001 }, (_, i) => i),
			20_000,
		)
		expect(sampled.every).toBe(3)
		expect(sampled.points.length).toBeLessThanOrEqual(20_000)
		expect(sampled.points.slice(0, 3)).toEqual([0, 3, 6])
	})
})
