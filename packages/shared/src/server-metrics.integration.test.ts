import { db, eq, gte, instanceStatsSnapshots, pool, serverMetricsSamples } from '@faufil/db'
import { type MetricsPoint, generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { captureInstanceStatsSnapshot } from './instance-stats'
import { getServerMetrics, maintainServerMetrics, recordServerMetricsPoint } from './server-metrics'
import { createCaller, signUpAndAuthenticate } from './testing/router-harness'

// The dev/test database is shared and never reset, so every point lives in a far-future
// window that no real sampler or sibling suite writes to, and is cleaned around each test.
const BASE = new Date('2099-03-10T10:00:00Z')
const WINDOW_START = new Date('2090-01-01T00:00:00Z')
const WINDOW_END = new Date('2100-01-01T00:00:00Z')

function point(at: Date, overrides: Partial<MetricsPoint> = {}): MetricsPoint {
	return {
		capturedAt: at,
		disks: { '/': { usedBytes: 40e9, totalBytes: 100e9 } },
		memUsedBytes: 2e9,
		memTotalBytes: 8e9,
		swapUsedBytes: 0,
		cpuCoresUsed: 1,
		cpuCores: 2,
		load1: 0.5,
		cpuIowaitRatio: 0.01,
		netRxBytesPerSec: 1000,
		netTxBytesPerSec: 500,
		...overrides,
	}
}

const ZERO_COUNTERS = {
	usersTotal: 0,
	usersActive: 0,
	organizationsTotal: 0,
	organizationsFree: 0,
	organizationsPaid: 0,
	operationsPreparing: 0,
	operationsActive: 0,
	operationsClosed: 0,
	assetsTotal: 0,
	assetsFresh: 0,
	sessionsOpen: 0,
}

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

describe('server metrics storage', () => {
	it('fills the server columns of the hourly snapshot from the elapsed hour, with a simulated clock', async () => {
		const now = new Date(BASE.getTime() + 3_600_000) // 11:00, the CronJob run
		await recordServerMetricsPoint(point(new Date(BASE.getTime() + 60_000), { cpuCoresUsed: 1 }))
		await recordServerMetricsPoint(point(new Date(BASE.getTime() + 120_000), { cpuCoresUsed: 3 }))
		await captureInstanceStatsSnapshot(now)

		const [row] = await db
			.select()
			.from(instanceStatsSnapshots)
			.where(eq(instanceStatsSnapshots.capturedAt, now))
		expect(row?.serverCpuCoresUsedAvg).toBe(2)
		expect(row?.serverCpuCoresUsedMax).toBe(3)
		expect(row?.serverDisksMax?.['/']?.usedBytes).toBe(40e9)
	})

	it('leaves the server columns empty when the elapsed hour holds no point', async () => {
		const now = new Date(BASE.getTime() + 5 * 3_600_000)
		await captureInstanceStatsSnapshot(now)
		const [row] = await db
			.select()
			.from(instanceStatsSnapshots)
			.where(eq(instanceStatsSnapshots.capturedAt, now))
		expect(row?.serverCpuCoresUsedAvg).toBeNull()
		expect(row?.serverDisksMax).toBeNull()
	})

	it('purges minute points past 14 days with a simulated clock', async () => {
		const now = new Date('2099-06-01T12:30:00Z')
		const day = 86_400_000
		const oldMinute = new Date(now.getTime() - 15 * day)
		const freshMinute = new Date(now.getTime() - 13 * day)
		await recordServerMetricsPoint(point(oldMinute))
		await recordServerMetricsPoint(point(freshMinute))

		await maintainServerMetrics(now)

		const samples = await db
			.select()
			.from(serverMetricsSamples)
			.where(gte(serverMetricsSamples.capturedAt, WINDOW_START))
		expect(samples.map((s) => s.capturedAt.getTime())).toEqual([freshMinute.getTime()])
	})
})

describe('instanceAdmin.serverMetrics', () => {
	it('reads minute points for 1 h / 24 h and the hourly snapshots beyond', async () => {
		const now = new Date()
		await recordServerMetricsPoint(point(new Date(now.getTime() - 5 * 60_000)))
		const minute = await getServerMetrics('1h', now)
		expect(minute.granularity).toBe('minute')
		expect(minute.points.length).toBeGreaterThanOrEqual(1)

		const week = await getServerMetrics('7d', now)
		expect(week.granularity).toBe('hour')
	})

	it('forecasts a full disk only when usage grows', async () => {
		const now = new Date('2099-03-10T00:00:00Z')
		for (let d = 6; d >= 0; d--) {
			await db.insert(instanceStatsSnapshots).values({
				...ZERO_COUNTERS,
				id: generateId(),
				capturedAt: new Date(now.getTime() - d * 86_400_000),
				serverDisksMax: { '/': { usedBytes: 40e9 + (6 - d) * 5e9, totalBytes: 100e9 } },
			})
		}
		const result = await getServerMetrics('7d', now)
		// 5 GB/day from 70 GB used out of 100 GB: 6 days left.
		expect(result.diskDaysUntilFull['/']).toBeCloseTo(6, 1)
	})

	it('reports collection as not configured without FAUFIL_NODE_EXPORTER_URL', async () => {
		const previous = process.env.FAUFIL_NODE_EXPORTER_URL
		process.env.FAUFIL_NODE_EXPORTER_URL = ''
		try {
			expect((await getServerMetrics('1h')).configured).toBe(false)
		} finally {
			if (previous === undefined) Reflect.deleteProperty(process.env, 'FAUFIL_NODE_EXPORTER_URL')
			else process.env.FAUFIL_NODE_EXPORTER_URL = previous
		}
	})

	it('shows the capacity only when FAUFIL_NETWORK_CAPACITY_MBPS is set', async () => {
		const previous = process.env.FAUFIL_NETWORK_CAPACITY_MBPS
		try {
			process.env.FAUFIL_NETWORK_CAPACITY_MBPS = ''
			expect((await getServerMetrics('1h')).networkCapacityMbps).toBeNull()
			process.env.FAUFIL_NETWORK_CAPACITY_MBPS = '1000'
			expect((await getServerMetrics('1h')).networkCapacityMbps).toBe(1000)
		} finally {
			if (previous === undefined) Reflect.deleteProperty(process.env, 'FAUFIL_NETWORK_CAPACITY_MBPS')
			else process.env.FAUFIL_NETWORK_CAPACITY_MBPS = previous
		}
	})

	it('refuses an account that is not an Instance Manager with FORBIDDEN', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const error = await createCaller(ctx)
			.instanceAdmin.serverMetrics({ period: '1h' })
			.catch((e: unknown) => e)
		expect(error).toBeInstanceOf(TRPCError)
		expect((error as TRPCError).code).toBe('FORBIDDEN')
	})
})
