import { describe, expect, it } from 'vitest'

import type { LoadPoint } from './server-load'
import { findServerLoadProblems } from './server-load'
import { loadPercents, readServerLoadNow } from './server-load-now'

const now = new Date('2026-12-19T12:00:00Z')
const windowMs = 10 * 60_000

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

describe('readServerLoadNow', () => {
	it('gives the mean cores used, the newest memory and disks, the mean rates, in absolute values', () => {
		const reading = readServerLoadNow(
			[
				point(1, {
					cpuCoresUsed: 3.8,
					cpuCores: 4,
					memUsedBytes: 6e9,
					memTotalBytes: 8e9,
					disks: { '/': { usedBytes: 40e9, totalBytes: 100e9 } },
					netRxBytesPerSec: 300,
					netTxBytesPerSec: 100,
				}),
				point(5, {
					cpuCoresUsed: 0.2,
					cpuCores: 4,
					memUsedBytes: 7e9,
					memTotalBytes: 8e9,
					netRxBytesPerSec: 100,
					netTxBytesPerSec: 100,
				}),
			],
			{ now, windowMs, networkCapacityMbps: 1 },
		)
		expect(reading?.at).toEqual(point(1).capturedAt)
		expect(reading?.cpu).toEqual({ coresUsed: 2, cores: 4, percent: 50 })
		expect(reading?.memory).toEqual({ usedBytes: 6e9, totalBytes: 8e9, percent: 75 })
		expect(reading?.disks).toEqual({ '/': { usedBytes: 40e9, totalBytes: 100e9, percent: 40 } })
		expect(reading?.network).toEqual({
			rxBytesPerSec: 200,
			txBytesPerSec: 100,
			busiestBytesPerSec: 200,
			percent: 0.16,
		})
	})

	it('is null when no point of the window carries a machine figure', () => {
		expect(
			readServerLoadNow([point(11, { memUsedBytes: 1, memTotalBytes: 2 })], { now, windowMs }),
		).toBeNull()
		expect(readServerLoadNow([point(1)], { now, windowMs })).toBeNull()
	})

	it('dates the reading at the newest point that carries a figure', () => {
		const reading = readServerLoadNow([point(0), point(3, { memUsedBytes: 1, memTotalBytes: 2 })], {
			now,
			windowMs,
		})
		expect(reading?.at).toEqual(point(3).capturedAt)
		expect(reading?.network).toBeNull()
	})
	it('judges the CPU on the mean: 95 % on the last minute, 40 % over 10 minutes, nothing to report', () => {
		const cpu = (minutesAgo: number, cores: number) =>
			point(minutesAgo, { cpuCoresUsed: cores, cpuCores: 4 })
		const reading = readServerLoadNow([cpu(0, 3.8), cpu(1, 1), cpu(2, 1), cpu(3, 1), cpu(4, 1.2)], {
			now,
			windowMs,
		})
		expect(reading?.cpu?.percent).toBeCloseTo(40)
		expect(findServerLoadProblems(loadPercents(reading))).toEqual([])
	})
})
