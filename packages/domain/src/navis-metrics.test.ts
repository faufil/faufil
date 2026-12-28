import { describe, expect, it } from 'vitest'

import {
	LATENCY_BUCKETS_MS,
	RequestWindow,
	percentileFromBuckets,
	restartsInSeries,
	sumServices,
} from './navis-metrics'

describe('RequestWindow', () => {
	it('counts requests and 5xx and reports a p95 from the histogram', () => {
		const window = new RequestWindow()
		for (let i = 0; i < 95; i++) window.recordRequest(8)
		for (let i = 0; i < 5; i++) window.recordRequest(900)
		window.recordServerError()
		window.recordServerError()
		const snapshot = window.drain()
		expect(snapshot.requests).toBe(100)
		expect(snapshot.errors5xx).toBe(2)
		// 95 of 100 requests are under 10 ms: the 95th percentile sits in the 10 ms bucket.
		expect(snapshot.latencyP95Ms).toBe(10)
	})

	it('resets at every drain, so nothing leaks from one minute to the next', () => {
		const window = new RequestWindow()
		window.recordRequest(300)
		window.recordServerError()
		window.drain()
		expect(window.drain()).toEqual({ requests: 0, errors5xx: 0, latencyP95Ms: null })
	})

	it('keeps a bounded histogram: memory does not grow with the number of requests', () => {
		const window = new RequestWindow()
		for (let i = 0; i < 100_000; i++) window.recordRequest(i % 20_000)
		// Fixed-size state: one counter per bucket, never a list of durations.
		const state = window as unknown as { buckets: number[] }
		expect(state.buckets).toHaveLength(LATENCY_BUCKETS_MS.length + 1)
		expect(window.drain().requests).toBe(100_000)
	})

	it('reports the largest finite bound for a request slower than every bucket', () => {
		const window = new RequestWindow()
		window.recordRequest(60_000)
		expect(window.drain().latencyP95Ms).toBe(10_000)
	})
})

describe('percentileFromBuckets', () => {
	it('is null for an empty histogram', () => {
		expect(percentileFromBuckets(new Array(LATENCY_BUCKETS_MS.length + 1).fill(0), 0.95)).toBeNull()
	})
})

describe('restartsInSeries', () => {
	it('sums the positive steps and ignores a pod replaced from zero', () => {
		expect(restartsInSeries([0, 0, 1, 1, 3])).toBe(3)
		expect(restartsInSeries([5, 5, 0, 0, 1])).toBe(1)
		expect(restartsInSeries([2])).toBe(0)
	})
})

describe('sumServices', () => {
	it('adds memory and CPU, counting an unknown figure as nothing', () => {
		expect(
			sumServices({
				api: { memBytes: 100, cpuCores: 0.5, restartCount: 0 },
				mqtt: { memBytes: null, cpuCores: 0.25, restartCount: 1 },
			}),
		).toEqual({ memBytes: 100, cpuCores: 0.75 })
	})
})
