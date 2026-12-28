// Storage and read model of the "Serveur" tab. The API's sampler
// (apps/api/src/server-metrics-sampler.ts) fetches and parses node-exporter, then calls
// `recordServerMetricsPoint` once a minute and `maintainServerMetrics` to purge. The hourly
// CronJob's `captureInstanceStatsSnapshot` folds the elapsed hour into the server columns of
// `instance_stats_snapshots` through `summarizeServerMetricsHour`. Retention is plain SQL run
// from here, not a Timescale policy.
import {
	type DiskUsageByMountpoint,
	and,
	asc,
	db,
	gte,
	instanceStatsSnapshots,
	lt,
	serverMetricsSamples,
} from '@faufil/db'
import {
	EMPTY_NAVIS_POINT,
	type MetricsPoint,
	type NavisPoint,
	SERVER_METRICS_MINUTE_RETENTION_DAYS,
	SERVER_METRICS_PERIOD_SECONDS,
	type ServerMetricsPeriod,
	forecastDaysUntilFull,
	generateId,
	periodUsesSnapshots,
	serverConfig,
} from '@faufil/domain'
import { z } from 'zod'

import {
	navisColumnsOf,
	navisPointFromMinute,
	navisPointFromSnapshot,
	navisPointSchema,
	navisServicesSummarySchema,
	summarizeNavisHour,
	summarizeNavisServices,
} from './navis-metrics'

const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

// The `server_metrics_samples` row of one minute's point.
export function serverMetricsRow(point: MetricsPoint, navis: NavisPoint = EMPTY_NAVIS_POINT) {
	return {
		id: generateId(),
		capturedAt: point.capturedAt,
		disks: point.disks,
		memUsedBytes: point.memUsedBytes,
		memTotalBytes: point.memTotalBytes,
		swapUsedBytes: point.swapUsedBytes,
		cpuCoresUsed: point.cpuCoresUsed,
		cpuCores: point.cpuCores,
		load1: point.load1,
		cpuIowaitRatio: point.cpuIowaitRatio,
		netRxBytesPerSec: point.netRxBytesPerSec,
		netTxBytesPerSec: point.netTxBytesPerSec,
		...navisColumnsOf(navis),
	} satisfies typeof serverMetricsSamples.$inferInsert
}

export async function recordServerMetricsPoint(
	point: MetricsPoint,
	navis: NavisPoint = EMPTY_NAVIS_POINT,
): Promise<void> {
	await db.insert(serverMetricsSamples).values(serverMetricsRow(point, navis))
}

function nums(values: (number | null)[]): number[] {
	return values.filter((v): v is number => v !== null)
}
const maxOf = (values: (number | null)[]) => {
	const n = nums(values)
	return n.length ? Math.max(...n) : null
}
const avgOf = (values: (number | null)[]) => {
	const n = nums(values)
	return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null
}

// Fold the minute points of the hour ending at `now` into the server columns of an
// `instance_stats_snapshots` row: the maximum of each gauge, the mean and maximum of each
// rate. Every column is null when the hour holds no point, so nothing is invented.
export async function summarizeServerMetricsHour(now: Date) {
	const rows = await db
		.select()
		.from(serverMetricsSamples)
		.where(
			and(
				gte(serverMetricsSamples.capturedAt, new Date(now.getTime() - HOUR_MS)),
				lt(serverMetricsSamples.capturedAt, now),
			),
		)
		.orderBy(asc(serverMetricsSamples.capturedAt))
	const last = rows[rows.length - 1]
	// Per mount point, the highest usage seen in the hour.
	const disks: DiskUsageByMountpoint = {}
	for (const row of rows) {
		for (const [mount, usage] of Object.entries(row.disks ?? {})) {
			const known = disks[mount]
			if (!known || usage.usedBytes > known.usedBytes) disks[mount] = usage
		}
	}
	return {
		...summarizeNavisHour(rows),
		serverDisksMax: last ? disks : null,
		serverMemUsedBytesMax: maxOf(rows.map((r) => r.memUsedBytes)),
		serverMemTotalBytes: last?.memTotalBytes ?? null,
		serverSwapUsedBytesMax: maxOf(rows.map((r) => r.swapUsedBytes)),
		serverCpuCoresUsedAvg: avgOf(rows.map((r) => r.cpuCoresUsed)),
		serverCpuCoresUsedMax: maxOf(rows.map((r) => r.cpuCoresUsed)),
		serverCpuCores: last?.cpuCores ?? null,
		serverLoad1Avg: avgOf(rows.map((r) => r.load1)),
		serverLoad1Max: maxOf(rows.map((r) => r.load1)),
		serverCpuIowaitRatioAvg: avgOf(rows.map((r) => r.cpuIowaitRatio)),
		serverCpuIowaitRatioMax: maxOf(rows.map((r) => r.cpuIowaitRatio)),
		serverNetRxBytesPerSecAvg: avgOf(rows.map((r) => r.netRxBytesPerSec)),
		serverNetRxBytesPerSecMax: maxOf(rows.map((r) => r.netRxBytesPerSec)),
		serverNetTxBytesPerSecAvg: avgOf(rows.map((r) => r.netTxBytesPerSec)),
		serverNetTxBytesPerSecMax: maxOf(rows.map((r) => r.netTxBytesPerSec)),
	}
}

// Called by the sampler on each tick: purge the minute points past retention. Cheap (one
// indexed range delete) and idempotent, so it needs no "already done" bookkeeping.
export async function maintainServerMetrics(now: Date = new Date()): Promise<void> {
	await db
		.delete(serverMetricsSamples)
		.where(
			lt(
				serverMetricsSamples.capturedAt,
				new Date(now.getTime() - SERVER_METRICS_MINUTE_RETENTION_DAYS * DAY_MS),
			),
		)
}

const diskUsageSchema = z.record(z.object({ usedBytes: z.number(), totalBytes: z.number() }))
const nullableNumber = z.number().nullable()

export const serverMetricsPointSchema = navisPointSchema.extend({
	at: z.string(),
	disks: diskUsageSchema,
	memUsedBytes: nullableNumber,
	memTotalBytes: nullableNumber,
	swapUsedBytes: nullableNumber,
	cpuCoresUsed: nullableNumber,
	cpuCoresUsedMax: nullableNumber,
	cpuCores: nullableNumber,
	load1: nullableNumber,
	cpuIowaitRatio: nullableNumber,
	netRxBytesPerSec: nullableNumber,
	netRxBytesPerSecMax: nullableNumber,
	netTxBytesPerSec: nullableNumber,
	netTxBytesPerSecMax: nullableNumber,
})
export type ServerMetricsPointDto = z.infer<typeof serverMetricsPointSchema>

export const serverMetricsOutputSchema = z.object({
	// False when NAVIS_NODE_EXPORTER_URL is unset: the screen says collection is not configured.
	configured: z.boolean(),
	networkCapacityMbps: z.number().nullable(),
	granularity: z.enum(['minute', 'hour']),
	points: z.array(serverMetricsPointSchema),
	// Days until each tracked mount point is full, from the last 7 days. Null when usage
	// does not grow (or there is too little history).
	diskDaysUntilFull: z.record(z.number().nullable()),
	// Restarts and share of the services over the period (the Faufil block).
	navisServices: navisServicesSummarySchema,
	// Bytes transferred over the period, from the mean rate.
	networkTotals: z.object({ rxBytes: z.number(), txBytes: z.number() }),
})
export type ServerMetricsOutput = z.infer<typeof serverMetricsOutputSchema>

export async function getServerMetrics(
	period: ServerMetricsPeriod,
	now: Date = new Date(),
): Promise<ServerMetricsOutput> {
	const config = serverConfig().metrics
	const since = new Date(now.getTime() - SERVER_METRICS_PERIOD_SECONDS[period] * 1000)
	const hourly = periodUsesSnapshots(period)

	const points: ServerMetricsPointDto[] = hourly
		? (
				await db
					.select()
					.from(instanceStatsSnapshots)
					.where(gte(instanceStatsSnapshots.capturedAt, since))
					.orderBy(asc(instanceStatsSnapshots.capturedAt))
			).map((r) => ({
				at: r.capturedAt.toISOString(),
				disks: r.serverDisksMax ?? {},
				memUsedBytes: r.serverMemUsedBytesMax,
				memTotalBytes: r.serverMemTotalBytes,
				swapUsedBytes: r.serverSwapUsedBytesMax,
				cpuCoresUsed: r.serverCpuCoresUsedAvg,
				cpuCoresUsedMax: r.serverCpuCoresUsedMax,
				cpuCores: r.serverCpuCores,
				load1: r.serverLoad1Avg,
				cpuIowaitRatio: r.serverCpuIowaitRatioAvg,
				netRxBytesPerSec: r.serverNetRxBytesPerSecAvg,
				netRxBytesPerSecMax: r.serverNetRxBytesPerSecMax,
				netTxBytesPerSec: r.serverNetTxBytesPerSecAvg,
				netTxBytesPerSecMax: r.serverNetTxBytesPerSecMax,
				...navisPointFromSnapshot(r),
			}))
		: (
				await db
					.select()
					.from(serverMetricsSamples)
					.where(gte(serverMetricsSamples.capturedAt, since))
					.orderBy(asc(serverMetricsSamples.capturedAt))
			).map((r) => ({
				at: r.capturedAt.toISOString(),
				disks: r.disks ?? {},
				memUsedBytes: r.memUsedBytes,
				memTotalBytes: r.memTotalBytes,
				swapUsedBytes: r.swapUsedBytes,
				cpuCoresUsed: r.cpuCoresUsed,
				cpuCoresUsedMax: r.cpuCoresUsed,
				cpuCores: r.cpuCores,
				load1: r.load1,
				cpuIowaitRatio: r.cpuIowaitRatio,
				netRxBytesPerSec: r.netRxBytesPerSec,
				netRxBytesPerSecMax: r.netRxBytesPerSec,
				netTxBytesPerSec: r.netTxBytesPerSec,
				netTxBytesPerSecMax: r.netTxBytesPerSec,
				...navisPointFromMinute(r),
			}))

	// Disk forecast always reads the last 7 days of hourly snapshot maxima, whatever the period shown.
	const weekAgo = new Date(now.getTime() - 7 * DAY_MS)
	const week = await db
		.select({ at: instanceStatsSnapshots.capturedAt, disks: instanceStatsSnapshots.serverDisksMax })
		.from(instanceStatsSnapshots)
		.where(gte(instanceStatsSnapshots.capturedAt, weekAgo))
		.orderBy(asc(instanceStatsSnapshots.capturedAt))
	const diskDaysUntilFull: Record<string, number | null> = {}
	for (const mount of config.diskMountpoints) {
		const usage = week.flatMap((r) => {
			const d = r.disks?.[mount]
			return d ? [{ at: r.at, usedBytes: d.usedBytes, totalBytes: d.totalBytes }] : []
		})
		const total = usage[usage.length - 1]?.totalBytes ?? 0
		diskDaysUntilFull[mount] = forecastDaysUntilFull(usage, total)
	}

	// Bytes over the period: the mean rate times the time each point stands for.
	const stepSeconds = hourly ? 3600 : 60
	const sum = (pick: (p: ServerMetricsPointDto) => number | null) =>
		points.reduce((acc, p) => acc + (pick(p) ?? 0) * stepSeconds, 0)

	return {
		configured: config.nodeExporterUrl !== undefined,
		networkCapacityMbps: config.networkCapacityMbps ?? null,
		granularity: hourly ? 'hour' : 'minute',
		points,
		diskDaysUntilFull,
		navisServices: summarizeNavisServices(points, config.k8sNamespace !== undefined),
		networkTotals: {
			rxBytes: sum((p) => p.netRxBytesPerSec),
			txBytes: sum((p) => p.netTxBytesPerSec),
		},
	}
}
