import { describe, expect, it } from 'vitest'

import { type LoadPoint, findServerLoadProblems, readServerLoad } from './server-load'

const now = new Date('2026-12-19T12:00:00Z')

function point(minutesAgo: number, overrides: Partial<LoadPoint> = {}): LoadPoint {
	return {
		capturedAt: new Date(now.getTime() - minutesAgo * 60_000),
		disks: null,
		memUsedBytes: null,
		memTotalBytes: null,
		cpuCoresUsed: null,
		cpuCores: null,
		netRxBytesPerSec: null,
		netTxBytesPerSec: null,
		...overrides,
	}
}

describe('readServerLoad', () => {
	it('takes the fullest tracked mount point for the disk', () => {
		const reading = readServerLoad(
			[
				point(0, {
					disks: {
						'/': { usedBytes: 40, totalBytes: 100 },
						'/data': { usedBytes: 93, totalBytes: 100 },
					},
				}),
			],
			{ now },
		)
		expect(reading.disk).toBe(93)
	})

	it('reads gauges off the newest point and rates as a mean over the window', () => {
		const reading = readServerLoad(
			[
				point(0, { memUsedBytes: 50, memTotalBytes: 100, cpuCoresUsed: 2, cpuCores: 4 }),
				point(5, { memUsedBytes: 90, memTotalBytes: 100, cpuCoresUsed: 4, cpuCores: 4 }),
			],
			{ now },
		)
		expect(reading.memory).toBe(50)
		expect(reading.cpu).toBe(75)
	})

	it('leaves the network empty without a capacity, never a guess', () => {
		const points = [point(0, { netRxBytesPerSec: 1e8, netTxBytesPerSec: 1e8 })]
		expect(readServerLoad(points, { now }).network).toBeNull()
		expect(readServerLoad(points, { now, networkCapacityMbps: 1000 }).network).toBe(80)
	})

	it('ignores points outside the window and points from the future', () => {
		const reading = readServerLoad(
			[point(11, { cpuCoresUsed: 4, cpuCores: 4 }), point(-1, { cpuCoresUsed: 4, cpuCores: 4 })],
			{ now },
		)
		expect(reading.cpu).toBeNull()
	})
})

describe('findServerLoadProblems', () => {
	it('omits green resources and lists the worst level first', () => {
		const problems = findServerLoadProblems({ disk: 50, memory: 86, cpu: 96, network: null })
		expect(problems.map((f) => [f.resource, f.level])).toEqual([
			['cpu', 'alert'],
			['memory', 'warn'],
		])
	})

	it('is empty when everything is green', () => {
		expect(findServerLoadProblems({ disk: 10, memory: 10, cpu: 10, network: 10 })).toEqual([])
	})
})
