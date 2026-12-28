import { describe, expect, it } from 'vitest'

import { buildReplayActivity, movingAt } from './replay-activity'
import { type ReplayData, toReplayData } from './replay-track'

// One degree of latitude ≈ 111 km: 0.001° ≈ 111 m, well past the 25 m threshold.
function data(tracks: { assetId: string; samples: [number, number, number][] }[]): ReplayData {
	return toReplayData({
		tracks: tracks.map(({ assetId, samples }) => ({
			assetId,
			t: samples.map(([t]) => t),
			lat: samples.map(([, lat]) => lat),
			lon: samples.map(([, , lon]) => lon),
			heading: samples.map(() => null),
		})),
		assignments: [],
		truncated: false,
	})
}

describe('buildReplayActivity', () => {
	it('counts nothing for a Moyen that stays put', () => {
		const bins = buildReplayActivity(
			data([
				{
					assetId: 'a',
					samples: [
						[0, 45, 4],
						[500, 45, 4],
						[1000, 45, 4],
					],
				},
			]),
			0,
			1000,
			4,
		)
		expect(bins.map((b) => b.moving)).toEqual([0, 0, 0, 0])
		expect(bins.map((b) => b.start)).toEqual([0, 250, 500, 750])
		expect(bins.at(-1)?.end).toBe(1000)
	})

	it('counts a Moyen whose position changes by more than 25 m across a slice', () => {
		const bins = buildReplayActivity(
			data([
				{
					assetId: 'a',
					samples: [
						[0, 45, 4],
						[600, 45.001, 4],
					],
				},
			]),
			0,
			1000,
			4,
		)
		// 0–250 and 250–500: still at the first sample; 500–750: moved at 600.
		expect(bins.map((b) => b.moving)).toEqual([0, 0, 1, 0])
	})

	it('ignores a jitter under the threshold', () => {
		const bins = buildReplayActivity(
			data([
				{
					assetId: 'a',
					samples: [
						[0, 45, 4],
						[600, 45.0001, 4],
					],
				},
			]),
			0,
			1000,
			4,
		)
		expect(bins.map((b) => b.moving)).toEqual([0, 0, 0, 0])
	})

	it('ignores a Moyen with no sample before the slice', () => {
		const bins = buildReplayActivity(
			data([
				{
					assetId: 'a',
					samples: [
						[300, 45, 4],
						[400, 45.01, 4],
					],
				},
			]),
			0,
			1000,
			4,
		)
		// 250–500: no position at 250, so its first appearance is not a movement.
		expect(bins.map((b) => b.moving)).toEqual([0, 0, 0, 0])
	})

	it('adds up several Moyens in the same slice', () => {
		const bins = buildReplayActivity(
			data([
				{
					assetId: 'a',
					samples: [
						[0, 45, 4],
						[600, 45.001, 4],
					],
				},
				{
					assetId: 'b',
					samples: [
						[0, 46, 5],
						[700, 46, 5.002],
					],
				},
				{ assetId: 'c', samples: [[0, 47, 6]] },
			]),
			0,
			1000,
			4,
		)
		expect(bins.map((b) => b.moving)).toEqual([0, 0, 2, 0])
	})

	it('returns no slice for an empty or reversed span', () => {
		expect(buildReplayActivity(data([]), 1000, 1000, 4)).toEqual([])
		expect(buildReplayActivity(data([]), 1000, 0, 4)).toEqual([])
	})
})

describe('movingAt', () => {
	const bins = [
		{ start: 0, end: 10, moving: 1 },
		{ start: 10, end: 20, moving: 3 },
	]
	it('reads the slice holding the instant, the last one at the live edge', () => {
		expect(movingAt(bins, 0)).toBe(1)
		expect(movingAt(bins, 15)).toBe(3)
		expect(movingAt(bins, 20)).toBe(3)
	})
	it('is 0 outside the span or without slices', () => {
		expect(movingAt(bins, -5)).toBe(0)
		expect(movingAt([], 5)).toBe(0)
	})
})
