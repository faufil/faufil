import type { LoadPoint } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { checkCpu, checkMemoryFromPoints, checkNetwork } from './load-checks'

const now = new Date('2026-08-31T12:00:00.000Z')

// navis-cpu / navis-network / self-hosted navis-capacity read the minute points.
function loadPoint(minutesAgo: number, overrides: Partial<LoadPoint> = {}): LoadPoint {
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

// A flat window of ten one-minute points at the given CPU percent of a 4-core machine.
function cpuPoints(percent: number): LoadPoint[] {
	return Array.from({ length: 10 }, (_, i) =>
		loadPoint(i, { cpuCoresUsed: (percent / 100) * 4, cpuCores: 4 }),
	)
}

describe('checkCpu', () => {
	it.each([
		[84, 'ok'],
		[85, 'warn'],
		[94, 'warn'],
		[95, 'alert'],
	] as const)('is %s%% -> %s', (percent, status) => {
		expect(checkCpu({ points: cpuPoints(percent), now })?.status).toBe(status)
	})

	it('judges the mean of the window, so a one-minute spike alerts nobody', () => {
		const points = cpuPoints(10)
		points[3] = loadPoint(3, { cpuCoresUsed: 4, cpuCores: 4 }) // 100% for one minute
		expect(checkCpu({ points, now })?.status).toBe('ok')
	})

	it('has no verdict (ping withheld) when no point is recent', () => {
		const stale = [loadPoint(11, { cpuCoresUsed: 4, cpuCores: 4 })]
		expect(checkCpu({ points: stale, now })).toBeNull()
		expect(checkCpu({ points: [], now })).toBeNull()
	})
})

describe('checkNetwork', () => {
	// 1000 Mbit/s = 125 MB/s.
	const bytesPerSecAt = (percent: number) => (percent / 100) * 125_000_000
	const points = (rxPercent: number, txPercent = 0) =>
		Array.from({ length: 10 }, (_, i) =>
			loadPoint(i, {
				netRxBytesPerSec: bytesPerSecAt(rxPercent),
				netTxBytesPerSec: bytesPerSecAt(txPercent),
			}),
		)

	it.each([
		[79, 'ok'],
		[80, 'warn'],
		[94, 'warn'],
		[95, 'alert'],
	] as const)('is %s%% of the line -> %s', (percent, status) => {
		expect(checkNetwork({ points: points(percent), now, capacityMbps: 1000 })?.status).toBe(status)
	})

	it('reads the busier direction, whichever it is', () => {
		expect(checkNetwork({ points: points(1, 96), now, capacityMbps: 1000 })?.status).toBe('alert')
	})

	it('has no verdict without a configured capacity (the script logs and skips)', () => {
		expect(checkNetwork({ points: points(99), now, capacityMbps: undefined })).toBeNull()
	})

	it('has no verdict (ping withheld) when no point is recent', () => {
		expect(checkNetwork({ points: [], now, capacityMbps: 1000 })).toBeNull()
	})
})

describe('checkMemoryFromPoints (self-hosted navis-capacity)', () => {
	const memory = (percent: number) => [loadPoint(0, { memUsedBytes: percent, memTotalBytes: 100 })]

	it('uses the capacity thresholds (85 / 92)', () => {
		expect(checkMemoryFromPoints({ points: memory(84), now })?.status).toBe('ok')
		expect(checkMemoryFromPoints({ points: memory(85), now })?.status).toBe('warn')
		expect(checkMemoryFromPoints({ points: memory(92), now })?.status).toBe('alert')
	})

	it('has no verdict when no point is recent', () => {
		expect(checkMemoryFromPoints({ points: [], now })).toBeNull()
	})
})
