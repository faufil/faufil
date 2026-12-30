// The shape of `instanceAdmin.serverMetrics`, the read behind Santé.
import { z } from 'zod'

import { navisPointSchema, navisServicesSummarySchema } from './navis-metrics'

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

const gaugeSchema = z.object({ usedBytes: z.number(), totalBytes: z.number(), percent: z.number() })

// The machine now, whatever the period: `readServerLoadNow` on the minute points of the last
// 10 minutes. Null when none of them carries a machine figure.
export const serverMetricsNowSchema = z
	.object({
		at: z.string(),
		cpu: z.object({ coresUsed: z.number(), cores: z.number(), percent: z.number() }).nullable(),
		memory: gaugeSchema.nullable(),
		disks: z.record(gaugeSchema),
		network: z
			.object({
				rxBytesPerSec: nullableNumber,
				txBytesPerSec: nullableNumber,
				busiestBytesPerSec: z.number(),
				percent: nullableNumber,
			})
			.nullable(),
	})
	.nullable()

const peakSchema = z.object({ value: z.number(), at: z.string() }).nullable()

// The highest value of each resource over the period, with its instant. Beyond 24 h, the
// hourly maxima. Network is the busier direction, as in `current`.
export const serverMetricsPeaksSchema = z.object({
	cpu: peakSchema,
	memory: peakSchema,
	network: peakSchema,
	disks: z.record(peakSchema),
})
export type ServerMetricsPeaks = z.infer<typeof serverMetricsPeaksSchema>

export const serverMetricsOutputSchema = z.object({
	// False when FAUFIL_NODE_EXPORTER_URL is unset: the screen says collection is not configured.
	configured: z.boolean(),
	networkCapacityMbps: z.number().nullable(),
	granularity: z.enum(['minute', 'hour']),
	points: z.array(serverMetricsPointSchema),
	current: serverMetricsNowSchema,
	// The newest minute point that carries a machine figure, to say since when nothing came.
	lastMeasuredAt: z.string().nullable(),
	peaks: serverMetricsPeaksSchema,
	// Days until each tracked mount point is full, from the last 7 days. Null when usage
	// does not grow (or there is too little history).
	diskDaysUntilFull: z.record(z.number().nullable()),
	// Restarts and share of the services over the period (the Faufil block).
	navisServices: navisServicesSummarySchema,
	// Bytes transferred over the period, from the mean rate.
	networkTotals: z.object({ rxBytes: z.number(), txBytes: z.number() }),
})
export type ServerMetricsOutput = z.infer<typeof serverMetricsOutputSchema>
