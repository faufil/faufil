import { and, db, gte, instanceStatsSnapshots, lt, pool, serverMetricsSamples } from '@faufil/db'
import { type MetricsPoint, SERVER_METRICS_PERIODS } from '@faufil/domain'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { captureInstanceStatsSnapshot } from './instance-stats'
import { getServerMetrics, recordServerMetricsPoint } from './server-metrics'

// The dev/test database is shared and never reset: every point lives in a far-future window
// no real sampler or sibling suite writes to (the 2098 one is this file's own).
const NOW = new Date('2098-05-10T12:00:00Z')
const WINDOW_START = new Date('2098-01-01T00:00:00Z')
const WINDOW_END = new Date('2099-01-01T00:00:00Z')
const MIN = 60_000

function point(minutesAgo: number, overrides: Partial<MetricsPoint> = {}): MetricsPoint {
	return {
		capturedAt: new Date(NOW.getTime() - minutesAgo * MIN),
		disks: { '/': { usedBytes: 40e9, totalBytes: 100e9 } },
		memUsedBytes: 2e9,
		memTotalBytes: 8e9,
		swapUsedBytes: 0,
		cpuCoresUsed: 1,
		cpuCores: 4,
		load1: 0.5,
		cpuIowaitRatio: 0.01,
		netRxBytesPerSec: 1000,
		netTxBytesPerSec: 500,
		...overrides,
	}
}

async function clean() {
	for (const table of [serverMetricsSamples, instanceStatsSnapshots]) {
		await db
			.delete(table)
			.where(and(gte(table.capturedAt, WINDOW_START), lt(table.capturedAt, WINDOW_END)))
	}
}

beforeEach(clean)
afterAll(async () => {
	await clean()
	await pool.end()
})

describe('instanceAdmin.serverMetrics, the machine now and the peaks', () => {
	it('gives the same `current` for the five periods at the same instant', async () => {
		await recordServerMetricsPoint(point(1, { cpuCoresUsed: 3.8, memUsedBytes: 7e9 }))
		await recordServerMetricsPoint(point(4, { cpuCoresUsed: 0.2 }))
		await recordServerMetricsPoint(point(30, { cpuCoresUsed: 4 }))

		const answers = []
		for (const period of SERVER_METRICS_PERIODS) answers.push(await getServerMetrics(period, NOW))
		const [first] = answers
		expect(first?.current).toMatchObject({
			at: point(1).capturedAt.toISOString(),
			cpu: { coresUsed: 2, cores: 4, percent: 50 },
			memory: { usedBytes: 7e9, totalBytes: 8e9 },
		})
		for (const answer of answers) expect(answer.current).toEqual(first?.current)
	})

	it('has no `current` and says since when, once the collection stopped', async () => {
		await recordServerMetricsPoint(point(25))
		const answer = await getServerMetrics('24h', NOW)
		expect(answer.current).toBeNull()
		expect(answer.lastMeasuredAt).toBe(point(25).capturedAt.toISOString())
	})

	it('gives the exact peak and its instant in minute points', async () => {
		await recordServerMetricsPoint(point(50, { cpuCoresUsed: 3.6, netTxBytesPerSec: 9000 }))
		await recordServerMetricsPoint(point(20, { memUsedBytes: 6.3e9 }))
		await recordServerMetricsPoint(point(2))
		const { peaks } = await getServerMetrics('1h', NOW)
		expect(peaks.cpu).toEqual({ value: 3.6, at: point(50).capturedAt.toISOString() })
		expect(peaks.memory).toEqual({ value: 6.3e9, at: point(20).capturedAt.toISOString() })
		expect(peaks.network).toEqual({ value: 9000, at: point(50).capturedAt.toISOString() })
		expect(peaks.disks['/']).toEqual({ value: 40e9, at: point(50).capturedAt.toISOString() })
	})

	it('reads the hourly maxima beyond 24 h, the cores included', async () => {
		const hourEnd = new Date(NOW.getTime() - 3 * 60 * MIN)
		await recordServerMetricsPoint(point(200, { cpuCoresUsed: 3.9 }))
		await recordServerMetricsPoint(point(190, { cpuCoresUsed: 0.1 }))
		await captureInstanceStatsSnapshot(hourEnd)
		const { peaks, granularity } = await getServerMetrics('7d', NOW)
		expect(granularity).toBe('hour')
		expect(peaks.cpu).toEqual({ value: 3.9, at: hourEnd.toISOString() })
	})

	it('has no peak when the period holds no point', async () => {
		const { peaks } = await getServerMetrics('1h', NOW)
		expect(peaks).toEqual({ cpu: null, memory: null, network: null, disks: {} })
	})
})
