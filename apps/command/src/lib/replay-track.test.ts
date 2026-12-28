import { describe, expect, it } from 'vitest'

import {
	appendReplayData,
	crewAt,
	lastIndexAtOrBefore,
	positionAt,
	replayStateAt,
	toReplayData,
	trailUntil,
} from './replay-track'

const data = toReplayData({
	tracks: [
		{
			assetId: 'a1',
			t: [1000, 2000, 3000],
			lat: [48.1, 48.2, 48.3],
			lon: [2.1, 2.2, 2.3],
			heading: [null, 90, 180],
		},
		{ assetId: 'a2', t: [2500], lat: [45], lon: [1], heading: [null] },
	],
	assignments: [
		{ assetId: 'a1', userId: 'u1', userName: 'Alice', startedAt: 500, endedAt: 2000 },
		{ assetId: 'a1', userId: 'u2', userName: 'Bob', startedAt: 2000, endedAt: null },
	],
	truncated: false,
})
const a1 = data.tracks[0]
if (!a1) throw new Error('fixture')

describe('lastIndexAtOrBefore', () => {
	it('finds the last sample ≤ T by binary search', () => {
		const times = [10, 20, 30, 40, 50]
		expect(lastIndexAtOrBefore(times, 5)).toBe(-1)
		expect(lastIndexAtOrBefore(times, 10)).toBe(0)
		expect(lastIndexAtOrBefore(times, 35)).toBe(2)
		expect(lastIndexAtOrBefore(times, 50)).toBe(4)
		expect(lastIndexAtOrBefore(times, 99)).toBe(4)
		expect(lastIndexAtOrBefore([], 99)).toBe(-1)
	})
})

describe('positionAt', () => {
	it('hides the Moyen before its first sample', () => {
		expect(positionAt(a1, 999)).toBeNull()
	})

	it('returns the sample at exactly T', () => {
		expect(positionAt(a1, 2000)).toEqual({
			assetId: 'a1',
			lat: 48.2,
			lon: 2.2,
			heading: 90,
			at: 2000,
		})
	})

	it('holds the previous sample between two samples (no interpolation)', () => {
		expect(positionAt(a1, 2999)).toMatchObject({ lat: 48.2, lon: 2.2, at: 2000 })
	})

	it('holds the last sample after the end', () => {
		expect(positionAt(a1, 99_999)).toMatchObject({ lat: 48.3, at: 3000 })
	})
})

describe('trailUntil', () => {
	it('is the prefix of the line ending on the sample shown at T', () => {
		expect(trailUntil(a1, 999)).toEqual([])
		expect(trailUntil(a1, 2500)).toEqual([
			[2.1, 48.1],
			[2.2, 48.2],
		])
		expect(trailUntil(a1, 3000)).toHaveLength(3)
	})
})

describe('crewAt', () => {
	it('keeps open and not-yet-closed Assignments, drops a closed one', () => {
		expect(crewAt(data.assignments, 1500)).toEqual([
			{ assetId: 'a1', userId: 'u1', userName: 'Alice' },
		])
		// endedAt is exclusive, startedAt inclusive.
		expect(crewAt(data.assignments, 2000)).toEqual([
			{ assetId: 'a1', userId: 'u2', userName: 'Bob' },
		])
		expect(crewAt(data.assignments, 100)).toEqual([])
	})
})

describe('replayStateAt', () => {
	it('reads markers, trails and crew from the same instant', () => {
		const state = replayStateAt(data, 2000)
		expect(state.positions.map((p) => p.assetId)).toEqual(['a1'])
		expect(state.trails).toEqual([
			{
				assetId: 'a1',
				coordinates: [
					[2.1, 48.1],
					[2.2, 48.2],
				],
			},
		])
		expect(state.crew.map((c) => c.userId)).toEqual(['u2'])
	})
})

describe('appendReplayData', () => {
	it('appends only samples after the last one held, and adds new Moyens', () => {
		const merged = appendReplayData(data, {
			tracks: [
				{ assetId: 'a1', t: [3000, 4000], lat: [48.3, 48.4], lon: [2.3, 2.4], heading: [180, 0] },
				{ assetId: 'a3', t: [3500], lat: [44], lon: [0.5], heading: [null] },
			],
			assignments: [],
			truncated: false,
		})
		const merged1 = merged.tracks.find((track) => track.assetId === 'a1')
		expect(merged1?.t).toEqual([1000, 2000, 3000, 4000])
		expect(merged1?.coordinates.at(-1)).toEqual([2.4, 48.4])
		expect(merged.tracks.map((track) => track.assetId).sort()).toEqual(['a1', 'a2', 'a3'])
		expect(merged.assignments).toEqual([])
		// The base is left untouched.
		expect(a1.t).toEqual([1000, 2000, 3000])
	})
})
