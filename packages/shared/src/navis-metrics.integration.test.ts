import { db, eq, gte, inArray, instanceStatsSnapshots, pool, serverMetricsSamples } from '@faufil/db'
import { type MetricsPoint, type NavisPoint, generateId } from '@faufil/domain'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { captureInstanceStatsSnapshot } from './instance-stats'
import {
	countOpenSubscription,
	countPositionsReceivedSince,
	openRealtimeConnections,
	readDatabaseGauges,
} from './navis-metrics'
import { getServerMetrics, recordServerMetricsPoint } from './server-metrics'

// Same far-future window as server-metrics.integration.test.ts: the shared dev/test database
// is never reset, so nothing here may collide with a real sampler or a sibling suite.
const BASE = new Date('2098-03-10T10:00:00Z')
const WINDOW_START = new Date('2090-01-01T00:00:00Z')

const machine = (at: Date): MetricsPoint => ({
	capturedAt: at,
	disks: {},
	memUsedBytes: null,
	memTotalBytes: null,
	swapUsedBytes: null,
	cpuCoresUsed: null,
	cpuCores: null,
	load1: null,
	cpuIowaitRatio: null,
	netRxBytesPerSec: null,
	netTxBytesPerSec: null,
})

const navis = (overrides: Partial<NavisPoint> = {}): NavisPoint => ({
	requestsPerMin: 100,
	errors5xxPerMin: 0,
	latencyP95Ms: 50,
	eventLoopDelayP99Ms: 10,
	realtimeConnections: 5,
	processRssBytes: 400e6,
	dbSizeBytes: 3e9,
	positionsTableBytes: 2e9,
	dbConnections: 10,
	dbMaxConnections: 100,
	positionsPerMin: 300,
	services: null,
	...overrides,
})

async function clean() {
	await db.delete(serverMetricsSamples).where(gte(serverMetricsSamples.capturedAt, WINDOW_START))
	await db
		.delete(instanceStatsSnapshots)
		.where(gte(instanceStatsSnapshots.capturedAt, WINDOW_START))
}

beforeEach(clean)
afterAll(async () => {
	await clean()
	await pool.end()
})

describe('Faufil block storage', () => {
	it('writes each figure to the minute point and folds the hour into mean and maximum', async () => {
		const now = new Date(BASE.getTime() + 3_600_000)
		await recordServerMetricsPoint(
			machine(new Date(BASE.getTime() + 60_000)),
			navis({
				requestsPerMin: 100,
				latencyP95Ms: 50,
				services: { api: { memBytes: 400, cpuCores: 0.1, restartCount: 0 } },
			}),
		)
		await recordServerMetricsPoint(
			machine(new Date(BASE.getTime() + 120_000)),
			navis({
				requestsPerMin: 300,
				latencyP95Ms: 250,
				services: { api: { memBytes: 600, cpuCores: 0.3, restartCount: 1 } },
			}),
		)
		await captureInstanceStatsSnapshot(now)

		const [row] = await db
			.select()
			.from(instanceStatsSnapshots)
			.where(eq(instanceStatsSnapshots.capturedAt, now))
		expect(row?.navisRequestsPerMinAvg).toBe(200)
		expect(row?.navisRequestsPerMinMax).toBe(300)
		expect(row?.navisLatencyP95MsAvg).toBe(150)
		expect(row?.navisLatencyP95MsMax).toBe(250)
		expect(row?.navisDbConnectionsMax).toBe(10)
		expect(row?.navisServicesAvg?.api).toEqual({ memBytes: 500, cpuCores: 0.2, restartCount: 1 })
		expect(row?.navisServicesMax?.api).toEqual({ memBytes: 600, cpuCores: 0.3, restartCount: 1 })
	})

	it('leaves the Faufil columns empty when the elapsed hour holds no point', async () => {
		const now = new Date(BASE.getTime() + 5 * 3_600_000)
		await captureInstanceStatsSnapshot(now)
		const [row] = await db
			.select()
			.from(instanceStatsSnapshots)
			.where(eq(instanceStatsSnapshots.capturedAt, now))
		expect(row?.navisRequestsPerMinAvg).toBeNull()
		expect(row?.navisServicesMax).toBeNull()
	})

	it('reads the figures back, with the restarts and the services total of the period', async () => {
		const now = new Date()
		const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000)
		const services = (restartCount: number) => ({
			api: { memBytes: 400e6, cpuCores: 0.1, restartCount },
			postgres: { memBytes: 1e9, cpuCores: 0.4, restartCount: 0 },
		})
		const recent = [at(10), at(5)]
		try {
			await recordServerMetricsPoint(machine(recent[0] as Date), navis({ services: services(0) }))
			await recordServerMetricsPoint(machine(recent[1] as Date), navis({ services: services(2) }))

			const result = await getServerMetrics('1h', now)
			const last = result.points[result.points.length - 1]
			expect(last?.requestsPerMin).toBe(100)
			expect(last?.dbMaxConnections).toBe(100)
			expect(result.navisServices.available).toBe(true)
			expect(result.navisServices.restarts.api).toBe(2)
			expect(result.navisServices.restarts.postgres).toBe(0)
			expect(result.navisServices.total).toEqual({ memBytes: 1.4e9, cpuCores: 0.5 })
		} finally {
			await db.delete(serverMetricsSamples).where(inArray(serverMetricsSamples.capturedAt, recent))
		}
	})

	it('says the services are unavailable when no point carries them', async () => {
		const now = new Date()
		const recent = new Date(now.getTime() - 60_000)
		try {
			await recordServerMetricsPoint(machine(recent), navis())
			const result = await getServerMetrics('1h', now)
			expect(result.navisServices).toEqual({
				configured: false,
				available: false,
				restarts: {},
				total: null,
			})
		} finally {
			await db.delete(serverMetricsSamples).where(eq(serverMetricsSamples.capturedAt, recent))
		}
	})
})

describe('Faufil block readings', () => {
	it('reads the database size, connections and the maximum allowed', async () => {
		const gauges = await readDatabaseGauges()
		expect(gauges.dbSizeBytes).toBeGreaterThan(0)
		expect(gauges.positionsTableBytes).not.toBeNull()
		expect(gauges.dbConnections).toBeGreaterThanOrEqual(1)
		expect(gauges.dbMaxConnections).toBeGreaterThan(0)
	})

	it('counts positions on received_at, nothing in the future', async () => {
		expect(await countPositionsReceivedSince(new Date('2099-01-01T00:00:00Z'))).toBe(0)
	})

	it('counts open subscriptions up and down, including when one ends in error', async () => {
		const before = openRealtimeConnections()
		const ok = countOpenSubscription(async function* (_: null) {
			yield 1
		})
		const failing = countOpenSubscription(async function* (_: null) {
			yield 1
			throw new Error('aborted')
		})

		const first = ok(null)
		await first.next()
		const second = failing(null)
		await second.next()
		expect(openRealtimeConnections()).toBe(before + 2)

		await first.return(undefined)
		await expect(second.next()).rejects.toThrow('aborted')
		expect(openRealtimeConnections()).toBe(before)
	})
})
