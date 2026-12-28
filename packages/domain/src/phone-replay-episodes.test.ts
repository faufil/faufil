import { describe, expect, it } from 'vitest'

import type { ReplayPoint } from './phone-replay'
import { findReplayEpisodes } from './phone-replay-episodes'

// Données inventées.
const T0 = Date.parse('2026-03-14T08:00:00Z')
const SEC = 1_000
const MIN = 60_000

function live(atMs: number): ReplayPoint {
	return { capturedAt: new Date(atMs), receivedAt: new Date(atMs + 2 * SEC), batteryLevel: null }
}

/** `count` points pris toutes les 10 s à partir de `fromMs`, tous reçus à `receivedAtMs`. */
function burst(fromMs: number, count: number, receivedAtMs: number): ReplayPoint[] {
	return Array.from({ length: count }, (_, i) => ({
		capturedAt: new Date(fromMs + i * 10 * SEC),
		receivedAt: new Date(receivedAtMs),
		batteryLevel: null,
	}))
}

describe('findReplayEpisodes', () => {
	it('finds nothing when everything is live', () => {
		const points = Array.from({ length: 120 }, (_, i) => live(T0 + i * 30 * SEC))
		expect(findReplayEpisodes(points, [])).toEqual([])
	})

	it('finds one burst of 60 points', () => {
		const points = burst(T0, 60, T0 + 15 * MIN)
		const episodes = findReplayEpisodes(points, [])
		expect(episodes).toEqual([
			{
				kind: 'burst',
				receivedAt: new Date(T0 + 15 * MIN),
				from: new Date(T0),
				to: new Date(T0 + 590 * SEC),
				pointCount: 60,
				maxLagSeconds: 900,
			},
		])
	})

	it('does not call 5 points received together a burst when none is a minute late', () => {
		const points = burst(T0, 5, T0 + 55 * SEC)
		expect(findReplayEpisodes(points, []).map((e) => e.kind)).toEqual(['slowSending'])
	})

	it('finds spaced sending for three bursts 15 minutes apart', () => {
		// 15 minutes de points toutes les 10 s, envoyées d'un coup à la fin de chaque quart d'heure.
		const points = [0, 1, 2].flatMap((q) => burst(T0 + q * 15 * MIN, 90, T0 + (q + 1) * 15 * MIN))
		const episodes = findReplayEpisodes(points, [])
		expect(episodes.filter((e) => e.kind === 'burst')).toHaveLength(3)
		expect(episodes.filter((e) => e.kind === 'gap')).toEqual([])
		expect(episodes.find((e) => e.kind === 'spacedSending')).toEqual({
			kind: 'spacedSending',
			from: new Date(T0 + 15 * MIN),
			to: new Date(T0 + 45 * MIN),
			burstCount: 3,
			medianIntervalSeconds: 900,
		})
	})

	it('does not join two bursts with a live point received between them', () => {
		const points = [
			...burst(T0, 30, T0 + 370 * SEC),
			live(T0 + 380 * SEC),
			...burst(T0 + 390 * SEC, 30, T0 + 750 * SEC),
		]
		expect(findReplayEpisodes(points, []).map((e) => e.kind)).toEqual(['burst', 'burst'])
	})

	it('finds a gap of more than 3 minutes', () => {
		const points = [live(T0), live(T0 + 3 * MIN + SEC)]
		expect(findReplayEpisodes(points, [])).toEqual([
			{ kind: 'gap', from: new Date(T0), to: new Date(T0 + 3 * MIN + SEC), seconds: 181 },
		])
	})

	it('ignores a gap of exactly 3 minutes', () => {
		expect(findReplayEpisodes([live(T0), live(T0 + 3 * MIN)], [])).toEqual([])
	})

	it('ignores a gap covered by a Pause', () => {
		const points = [live(T0), live(T0 + 40 * MIN)]
		const pauses = [{ start: new Date(T0 + 10 * SEC), end: new Date(T0 + 40 * MIN - 10 * SEC) }]
		expect(findReplayEpisodes(points, pauses)).toEqual([])
	})

	it('finds slow sending: 5 points in a row more than 10 s late, outside a burst', () => {
		const slow = Array.from({ length: 6 }, (_, i) => ({
			capturedAt: new Date(T0 + i * 30 * SEC),
			receivedAt: new Date(T0 + i * 30 * SEC + 25 * SEC),
			batteryLevel: null,
		}))
		const points = [live(T0 - 30 * SEC), ...slow, live(T0 + 6 * 30 * SEC)]
		expect(findReplayEpisodes(points, [])).toEqual([
			{
				kind: 'slowSending',
				from: new Date(T0),
				to: new Date(T0 + 150 * SEC),
				pointCount: 6,
				maxLagSeconds: 25,
			},
		])
	})

	it('needs 5 slow points in a row', () => {
		const slow = Array.from({ length: 4 }, (_, i) => ({
			capturedAt: new Date(T0 + i * 30 * SEC),
			receivedAt: new Date(T0 + i * 30 * SEC + 25 * SEC),
			batteryLevel: null,
		}))
		expect(findReplayEpisodes(slow, [])).toEqual([])
	})
})
