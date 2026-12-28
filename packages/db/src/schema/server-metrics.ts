// The "Serveur" tab's time series, read from node-exporter and written by the API's
// sampler. One column per metric (precedent: `instance_stats_snapshots`), one
// row per minute. A null is an empty point (first sample, counter restart, read error), never
// a zero. `disks` is the one exception to one-column-per-metric: the tracked mount points are
// configurable, so it maps each mount point to `{ usedBytes, totalBytes }`. Machine-level
// numbers name no one, so this table sits outside the History anonymization pipeline;
// the 14-day retention is a plain SQL purge run by the sampler, not a Timescale policy
// (those can't be created inside the drizzle migration).

import type { ServicesUsage } from '@faufil/domain'
import { doublePrecision, index, jsonb, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core'

export type DiskUsageByMountpoint = Record<string, { usedBytes: number; totalBytes: number }>

export const serverMetricsSamples = pgTable(
	'server_metrics_samples',
	{
		id: uuid('id').primaryKey(),
		capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
		disks: jsonb('disks').$type<DiskUsageByMountpoint>(),
		memUsedBytes: doublePrecision('mem_used_bytes'),
		memTotalBytes: doublePrecision('mem_total_bytes'),
		swapUsedBytes: doublePrecision('swap_used_bytes'),
		cpuCoresUsed: doublePrecision('cpu_cores_used'),
		cpuCores: doublePrecision('cpu_cores'),
		load1: doublePrecision('load1'),
		cpuIowaitRatio: doublePrecision('cpu_iowait_ratio'),
		netRxBytesPerSec: doublePrecision('net_rx_bytes_per_sec'),
		netTxBytesPerSec: doublePrecision('net_tx_bytes_per_sec'),
		navisRequestsPerMin: doublePrecision('navis_requests_per_min'),
		navisErrors5xxPerMin: doublePrecision('navis_errors_5xx_per_min'),
		navisLatencyP95Ms: doublePrecision('navis_latency_p95_ms'),
		navisEventLoopDelayP99Ms: doublePrecision('navis_event_loop_delay_p99_ms'),
		navisRealtimeConnections: doublePrecision('navis_realtime_connections'),
		navisProcessRssBytes: doublePrecision('navis_process_rss_bytes'),
		navisDbSizeBytes: doublePrecision('navis_db_size_bytes'),
		navisPositionsTableBytes: doublePrecision('navis_positions_table_bytes'),
		navisDbConnections: doublePrecision('navis_db_connections'),
		navisDbMaxConnections: doublePrecision('navis_db_max_connections'),
		navisPositionsPerMin: doublePrecision('navis_positions_per_min'),
		navisServices: jsonb('navis_services').$type<ServicesUsage>(),
	},
	(table) => [index('server_metrics_samples_captured_at_idx').on(table.capturedAt)],
)

// The long-term history: server columns of `instance_stats_snapshots`, spread into that
// table (platform.ts). `captureInstanceStatsSnapshot` fills them from the minute points of
// the elapsed hour: the maximum of each gauge, the mean and maximum of each rate. All null
// when the hour holds no point (collection disabled, node-exporter down). No retention, like
// the rest of that table.
export const instanceStatsServerColumns = {
	serverDisksMax: jsonb('server_disks_max').$type<DiskUsageByMountpoint>(),
	serverMemUsedBytesMax: doublePrecision('server_mem_used_bytes_max'),
	serverMemTotalBytes: doublePrecision('server_mem_total_bytes'),
	serverSwapUsedBytesMax: doublePrecision('server_swap_used_bytes_max'),
	serverCpuCoresUsedAvg: doublePrecision('server_cpu_cores_used_avg'),
	serverCpuCoresUsedMax: doublePrecision('server_cpu_cores_used_max'),
	serverCpuCores: doublePrecision('server_cpu_cores'),
	serverLoad1Avg: doublePrecision('server_load1_avg'),
	serverLoad1Max: doublePrecision('server_load1_max'),
	serverCpuIowaitRatioAvg: doublePrecision('server_cpu_iowait_ratio_avg'),
	serverCpuIowaitRatioMax: doublePrecision('server_cpu_iowait_ratio_max'),
	serverNetRxBytesPerSecAvg: doublePrecision('server_net_rx_bytes_per_sec_avg'),
	serverNetRxBytesPerSecMax: doublePrecision('server_net_rx_bytes_per_sec_max'),
	serverNetTxBytesPerSecAvg: doublePrecision('server_net_tx_bytes_per_sec_avg'),
	serverNetTxBytesPerSecMax: doublePrecision('server_net_tx_bytes_per_sec_max'),
}

// The same history for what Faufil consumes: the mean and the maximum of each figure over the
// elapsed hour (null when no point), and the per-service usage of the hour (`navisServicesAvg`:
// mean memory and CPU; `navisServicesMax`: maximum memory, CPU and cumulative restart count).
export const instanceStatsNavisColumns = {
	navisRequestsPerMinAvg: doublePrecision('navis_requests_per_min_avg'),
	navisRequestsPerMinMax: doublePrecision('navis_requests_per_min_max'),
	navisErrors5xxPerMinAvg: doublePrecision('navis_errors_5xx_per_min_avg'),
	navisErrors5xxPerMinMax: doublePrecision('navis_errors_5xx_per_min_max'),
	navisLatencyP95MsAvg: doublePrecision('navis_latency_p95_ms_avg'),
	navisLatencyP95MsMax: doublePrecision('navis_latency_p95_ms_max'),
	navisEventLoopDelayP99MsAvg: doublePrecision('navis_event_loop_delay_p99_ms_avg'),
	navisEventLoopDelayP99MsMax: doublePrecision('navis_event_loop_delay_p99_ms_max'),
	navisRealtimeConnectionsAvg: doublePrecision('navis_realtime_connections_avg'),
	navisRealtimeConnectionsMax: doublePrecision('navis_realtime_connections_max'),
	navisProcessRssBytesAvg: doublePrecision('navis_process_rss_bytes_avg'),
	navisProcessRssBytesMax: doublePrecision('navis_process_rss_bytes_max'),
	navisDbSizeBytesAvg: doublePrecision('navis_db_size_bytes_avg'),
	navisDbSizeBytesMax: doublePrecision('navis_db_size_bytes_max'),
	navisPositionsTableBytesAvg: doublePrecision('navis_positions_table_bytes_avg'),
	navisPositionsTableBytesMax: doublePrecision('navis_positions_table_bytes_max'),
	navisDbConnectionsAvg: doublePrecision('navis_db_connections_avg'),
	navisDbConnectionsMax: doublePrecision('navis_db_connections_max'),
	navisDbMaxConnectionsAvg: doublePrecision('navis_db_max_connections_avg'),
	navisDbMaxConnectionsMax: doublePrecision('navis_db_max_connections_max'),
	navisPositionsPerMinAvg: doublePrecision('navis_positions_per_min_avg'),
	navisPositionsPerMinMax: doublePrecision('navis_positions_per_min_max'),
	navisServicesAvg: jsonb('navis_services_avg').$type<ServicesUsage>(),
	navisServicesMax: jsonb('navis_services_max').$type<ServicesUsage>(),
}
