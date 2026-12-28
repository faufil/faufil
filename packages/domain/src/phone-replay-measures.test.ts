import { describe, expect, it } from 'vitest'

import { lagSeconds } from './phone-replay'
import {
	type ReplayMeasure,
	clockOffsetAt,
	explainReplayEpisodes,
	findNoNetworkEpisodes,
	gapCause,
	launchClockOffsets,
	withClockOffset,
} from './phone-replay-measures'

const T0 = Date.parse('2026-12-27T10:00:00Z')
const at = (minutes: number) => new Date(T0 + minutes * 60_000)

function phone(minutes: number, extra: Partial<ReplayMeasure> = {}): ReplayMeasure {
	return {
		source: 'phone',
		capturedAt: at(minutes),
		network: '4g',
		isMoving: null,
		launchId: 'L1',
		uptimeMs: 1_000_000 + minutes * 60_000,
		awakeUptimeMs: 1_000_000 + minutes * 60_000,
		clockOffsetMs: 0,
		...extra,
	}
}

describe('clock offset', () => {
	it('keeps the smallest offset of each launch, the least skewed by the network', () => {
		const offsets = launchClockOffsets([
			phone(0, { clockOffsetMs: -299_200 }),
			phone(1, { clockOffsetMs: -299_900 }),
			phone(2, { clockOffsetMs: -299_500 }),
			phone(30, { launchId: 'L2', clockOffsetMs: 1_200 }),
		])
		expect(offsets).toEqual([
			{ launchId: 'L1', from: at(0), offsetMs: -299_900 },
			{ launchId: 'L2', from: at(30), offsetMs: 1_200 },
		])
		expect(clockOffsetAt(offsets, at(10))).toBe(-299_900)
		expect(clockOffsetAt(offsets, at(31))).toBe(1_200)
		expect(clockOffsetAt(offsets, at(-5))).toBe(-299_900)
		expect(clockOffsetAt([], at(0))).toBe(0)
	})

	it('gives the right delay, to the second, when the phone clock is 5 minutes ahead', () => {
		// Real capture at 10:00:00, received at 10:00:04 (server clock). The phone writes
		// 10:05:00. Its measures arrive with a network trip of 0.2 s to 1 s.
		const point = { capturedAt: new Date(T0 + 300_000), receivedAt: new Date(T0 + 4_000) }
		const offsets = launchClockOffsets([
			phone(0, { clockOffsetMs: -300_000 + 1_000 }),
			phone(1, { clockOffsetMs: -300_000 + 200 }),
		])
		expect(lagSeconds(point)).toBe(0)
		expect(Math.abs(lagSeconds(withClockOffset(point, offsets)) - 4)).toBeLessThanOrEqual(1)
	})

	it('ignores position rows and leaves a point unchanged without offset', () => {
		const point = { capturedAt: at(0), receivedAt: at(1) }
		const offsets = launchClockOffsets([{ ...phone(0), source: 'position', clockOffsetMs: 9 }])
		expect(offsets).toEqual([])
		expect(withClockOffset(point, offsets)).toBe(point)
	})
})

describe('no-network episodes', () => {
	it('reports 2 minutes and more without network, from the phone measures', () => {
		const episodes = findNoNetworkEpisodes([
			phone(0),
			phone(1, { network: 'none' }),
			phone(2, { network: 'none' }),
			{ ...phone(2.5), source: 'position', network: null },
			phone(4),
			phone(5, { network: 'none' }),
			phone(6),
		])
		expect(episodes).toEqual([{ kind: 'noNetwork', from: at(1), to: at(4), seconds: 180 }])
	})

	it('closes an episode still open on the last measure', () => {
		expect(
			findNoNetworkEpisodes([phone(0, { network: 'none' }), phone(3, { network: 'none' })]),
		).toEqual([{ kind: 'noNetwork', from: at(0), to: at(3), seconds: 180 }])
	})
})

describe('cause of a gap', () => {
	it('app stopped: the launch changes', () => {
		expect(gapCause([phone(0), phone(12, { launchId: 'L2' })], at(1), at(11))).toBe('appStopped')
	})

	it('phone asleep: the gap between the two uptimes grows', () => {
		const woke = phone(12, { awakeUptimeMs: 1_000_000 + 2 * 60_000 })
		expect(gapCause([phone(0), woke], at(1), at(11))).toBe('phoneAsleep')
	})

	it('no network: a measure of the gap has none', () => {
		expect(gapCause([phone(0), phone(5, { network: 'none' }), phone(12)], at(1), at(11))).toBe(
			'noNetwork',
		)
	})

	it('stationary: the last measure before the gap says not moving', () => {
		const still = { ...phone(1), source: 'position' as const, network: null, isMoving: false }
		expect(gapCause([phone(0), still, phone(12)], at(1), at(11))).toBe('stationary')
	})

	it('unknown otherwise, and without measures', () => {
		expect(gapCause([phone(0), phone(12)], at(1), at(11))).toBe('unknown')
		expect(gapCause([], at(1), at(11))).toBe('unknown')
	})

	it('explains each gap and adds the no-network episodes, in time order', () => {
		const episodes = explainReplayEpisodes(
			[{ kind: 'gap', from: at(1), to: at(11), seconds: 600 }],
			[phone(0, { network: 'none' }), phone(5, { network: 'none' }), phone(12)],
		)
		expect(episodes).toEqual([
			{ kind: 'noNetwork', from: at(0), to: at(12), seconds: 720 },
			{ kind: 'gap', from: at(1), to: at(11), seconds: 600, cause: 'noNetwork' },
		])
	})
})
