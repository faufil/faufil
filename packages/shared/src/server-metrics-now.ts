// What the top of Santé reads: the machine now (independent of the period) and the peaks of
// the period. `getServerMetrics` (server-metrics.ts) adds both to its answer.
import { and, db, desc, gte, isNotNull, lte, or, serverMetricsSamples } from '@faufil/db'
import { SERVER_LOAD_WINDOW_MS, readServerLoadNow } from '@faufil/domain'
import type { z } from 'zod'

import type {
	ServerMetricsPeaks,
	ServerMetricsPointDto,
	serverMetricsNowSchema,
} from './server-metrics-schema'

export async function readServerMetricsNow(
	now: Date,
	networkCapacityMbps: number | null,
): Promise<{ current: z.infer<typeof serverMetricsNowSchema>; lastMeasuredAt: string | null }> {
	const recent = await db
		.select()
		.from(serverMetricsSamples)
		.where(
			and(
				gte(serverMetricsSamples.capturedAt, new Date(now.getTime() - SERVER_LOAD_WINDOW_MS)),
				lte(serverMetricsSamples.capturedAt, now),
			),
		)
	const reading = readServerLoadNow(recent, {
		now,
		windowMs: SERVER_LOAD_WINDOW_MS,
		networkCapacityMbps,
	})
	if (reading) {
		const at = reading.at.toISOString()
		return { current: { ...reading, at }, lastMeasuredAt: at }
	}
	const [last] = await db
		.select({ at: serverMetricsSamples.capturedAt })
		.from(serverMetricsSamples)
		.where(
			and(
				lte(serverMetricsSamples.capturedAt, now),
				or(
					isNotNull(serverMetricsSamples.memUsedBytes),
					isNotNull(serverMetricsSamples.cpuCoresUsed),
					isNotNull(serverMetricsSamples.netRxBytesPerSec),
				),
			),
		)
		.orderBy(desc(serverMetricsSamples.capturedAt))
		.limit(1)
	return { current: null, lastMeasuredAt: last?.at.toISOString() ?? null }
}

type Peak = { value: number; at: string } | null

function highest(
	points: readonly ServerMetricsPointDto[],
	pick: (p: ServerMetricsPointDto) => number | null,
): Peak {
	let peak: Peak = null
	for (const p of points) {
		const value = pick(p)
		if (value !== null && (peak === null || value > peak.value)) peak = { value, at: p.at }
	}
	return peak
}

// The highest value of each resource over the period's points. Minute points carry their own
// value in the `…Max` fields, hourly ones the maximum of the hour, so one rule fits both.
export function periodPeaks(points: readonly ServerMetricsPointDto[]): ServerMetricsPeaks {
	const mounts = new Set(points.flatMap((p) => Object.keys(p.disks)))
	return {
		cpu: highest(points, (p) => p.cpuCoresUsedMax),
		memory: highest(points, (p) => p.memUsedBytes),
		network: highest(points, (p) =>
			p.netRxBytesPerSecMax === null && p.netTxBytesPerSecMax === null
				? null
				: Math.max(p.netRxBytesPerSecMax ?? 0, p.netTxBytesPerSecMax ?? 0),
		),
		disks: Object.fromEntries(
			[...mounts].map((m) => [m, highest(points, (p) => p.disks[m]?.usedBytes ?? null)]),
		),
	}
}
