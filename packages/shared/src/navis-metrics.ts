// The "Faufil" block of the Server tab: what Faufil consumes and suffers,
// stored next to the machine figures in `server_metrics_samples` (minute) and folded
// into `instance_stats_snapshots` (hour). The API's sampler gathers the in-process figures and
// the services; this module owns the open-subscription counter, the database readings and the
// hourly fold.
import {
	db,
	type instanceStatsSnapshots,
	positions,
	type serverMetricsSamples,
	sql,
} from '@faufil/db'
import { type NavisPoint, type ServicesUsage, restartsInSeries, sumServices } from '@faufil/domain'
import { z } from 'zod'

// --- Open realtime connections (SSE subscriptions) ---------------------------------------

let openSubscriptions = 0

export function openRealtimeConnections(): number {
	return openSubscriptions
}

// Wraps a subscription's generator so the counter follows its life: up when the client
// connects, down when it ends, whether it returns, throws or is aborted.
export function countOpenSubscription<Opts, T, R>(
	generator: (opts: Opts) => AsyncGenerator<T, R, unknown>,
): (opts: Opts) => AsyncGenerator<T, R, unknown> {
	return async function* (opts: Opts) {
		openSubscriptions += 1
		try {
			return yield* generator(opts)
		} finally {
			openSubscriptions -= 1
		}
	}
}

// --- Database readings ------------------------------------------------------------------

export interface DatabaseReading {
	dbSizeBytes: number | null
	positionsTableBytes: number | null
	dbConnections: number | null
	dbMaxConnections: number | null
}

async function scalar(query: ReturnType<typeof sql>): Promise<number | null> {
	try {
		const result = await db.execute<{ value: string | number | null }>(query)
		const value = result.rows[0]?.value
		return value === null || value === undefined ? null : Number(value)
	} catch {
		return null
	}
}

// Each reading fails on its own: a missing extension must blank one figure, not the block.
export async function readDatabaseGauges(): Promise<DatabaseReading> {
	const [dbSizeBytes, hypertableBytes, dbConnections, dbMaxConnections] = await Promise.all([
		scalar(sql`select pg_database_size(current_database()) as value`),
		scalar(sql`select hypertable_size('positions') as value`),
		scalar(
			sql`select count(*) as value from pg_stat_activity where backend_type = 'client backend'`,
		),
		scalar(sql`select current_setting('max_connections')::int as value`),
	])
	// Without TimescaleDB (a plain Postgres) the table is an ordinary relation.
	const positionsTableBytes =
		hypertableBytes ?? (await scalar(sql`select pg_total_relation_size('positions') as value`))
	return { dbSizeBytes, positionsTableBytes, dbConnections, dbMaxConnections }
}

// Positions the server received since `since`, on `received_at`: the honest reading, the same
// as `navis-realtime`'s, because a device's `captured_at` can be hours old.
export async function countPositionsReceivedSince(since: Date): Promise<number | null> {
	return scalar(
		sql`select count(*) as value from ${positions} where ${positions.receivedAt} >= ${since}`,
	)
}

// --- Storage ----------------------------------------------------------------------------

export function navisColumnsOf(point: NavisPoint) {
	return {
		navisRequestsPerMin: point.requestsPerMin,
		navisErrors5xxPerMin: point.errors5xxPerMin,
		navisLatencyP95Ms: point.latencyP95Ms,
		navisEventLoopDelayP99Ms: point.eventLoopDelayP99Ms,
		navisRealtimeConnections: point.realtimeConnections,
		navisProcessRssBytes: point.processRssBytes,
		navisDbSizeBytes: point.dbSizeBytes,
		navisPositionsTableBytes: point.positionsTableBytes,
		navisDbConnections: point.dbConnections,
		navisDbMaxConnections: point.dbMaxConnections,
		navisPositionsPerMin: point.positionsPerMin,
		navisServices: point.services,
	}
}

// The numeric figures of a minute row, by the stem shared with the snapshot columns.
const FIGURE_STEMS = [
	['RequestsPerMin', 'navisRequestsPerMin'],
	['Errors5xxPerMin', 'navisErrors5xxPerMin'],
	['LatencyP95Ms', 'navisLatencyP95Ms'],
	['EventLoopDelayP99Ms', 'navisEventLoopDelayP99Ms'],
	['RealtimeConnections', 'navisRealtimeConnections'],
	['ProcessRssBytes', 'navisProcessRssBytes'],
	['DbSizeBytes', 'navisDbSizeBytes'],
	['PositionsTableBytes', 'navisPositionsTableBytes'],
	['DbConnections', 'navisDbConnections'],
	['DbMaxConnections', 'navisDbMaxConnections'],
	['PositionsPerMin', 'navisPositionsPerMin'],
] as const

type MinuteRow = typeof serverMetricsSamples.$inferSelect

const present = (values: (number | null)[]) => values.filter((v): v is number => v !== null)
const maxOf = (values: (number | null)[]) => {
	const n = present(values)
	return n.length ? Math.max(...n) : null
}
const avgOf = (values: (number | null)[]) => {
	const n = present(values)
	return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null
}

// Per service over the hour: the mean memory and CPU, and the maximum of each figure
// (restartCount is cumulative, so its maximum is its latest value). Null when no point
// carried the services (docker-compose, metrics-server down).
function foldServices(rows: MinuteRow[]): { avg: ServicesUsage | null; max: ServicesUsage | null } {
	const withServices = rows.flatMap((r) => (r.navisServices ? [r.navisServices] : []))
	if (withServices.length === 0) return { avg: null, max: null }
	const names = new Set(withServices.flatMap((s) => Object.keys(s)))
	const avg: ServicesUsage = {}
	const max: ServicesUsage = {}
	for (const name of names) {
		const usages = withServices.flatMap((s) => (s[name] ? [s[name]] : []))
		avg[name] = {
			memBytes: avgOf(usages.map((u) => u.memBytes)),
			cpuCores: avgOf(usages.map((u) => u.cpuCores)),
			restartCount: maxOf(usages.map((u) => u.restartCount)) ?? 0,
		}
		max[name] = {
			memBytes: maxOf(usages.map((u) => u.memBytes)),
			cpuCores: maxOf(usages.map((u) => u.cpuCores)),
			restartCount: maxOf(usages.map((u) => u.restartCount)) ?? 0,
		}
	}
	return { avg, max }
}

// The Faufil columns of an `instance_stats_snapshots` row for the elapsed hour: the mean and
// the maximum of each figure, null when no point carried it.
export function summarizeNavisHour(rows: MinuteRow[]) {
	const columns: Record<string, number | ServicesUsage | null> = {}
	for (const [stem, minuteKey] of FIGURE_STEMS) {
		const values = rows.map((r) => r[minuteKey])
		columns[`navis${stem}Avg`] = avgOf(values)
		columns[`navis${stem}Max`] = maxOf(values)
	}
	const services = foldServices(rows)
	columns.navisServicesAvg = services.avg
	columns.navisServicesMax = services.max
	return columns as Pick<
		typeof instanceStatsSnapshots.$inferInsert,
		| `navis${(typeof FIGURE_STEMS)[number][0]}Avg`
		| `navis${(typeof FIGURE_STEMS)[number][0]}Max`
		| 'navisServicesAvg'
		| 'navisServicesMax'
	>
}

// --- Read model --------------------------------------------------------------------------

const nullableNumber = z.number().nullable()
const serviceUsageSchema = z.record(
	z.object({ memBytes: nullableNumber, cpuCores: nullableNumber, restartCount: z.number() }),
)

// The Faufil figures of one point of the curve. A minute point carries what was measured; an
// hourly point carries the mean of the rates (requests, errors, positions per minute) and the
// maximum of everything else, which is what sizing and incidents are read from.
export const navisPointSchema = z.object({
	requestsPerMin: nullableNumber,
	errors5xxPerMin: nullableNumber,
	latencyP95Ms: nullableNumber,
	eventLoopDelayP99Ms: nullableNumber,
	realtimeConnections: nullableNumber,
	processRssBytes: nullableNumber,
	dbSizeBytes: nullableNumber,
	positionsTableBytes: nullableNumber,
	dbConnections: nullableNumber,
	dbMaxConnections: nullableNumber,
	positionsPerMin: nullableNumber,
	services: serviceUsageSchema.nullable(),
})
export type NavisPointDto = z.infer<typeof navisPointSchema>

export const navisServicesSummarySchema = z.object({
	// False outside k3s (or when metrics-server could not be read): the lines say so.
	// False without FAUFIL_K8S_NAMESPACE (docker-compose): the services are not read at all.
	configured: z.boolean(),
	available: z.boolean(),
	// Restarts per service over the period shown.
	restarts: z.record(z.number()),
	// What the services add up to now, for the share of the machine (null when unavailable).
	total: z.object({ memBytes: z.number(), cpuCores: z.number() }).nullable(),
})
export type NavisServicesSummary = z.infer<typeof navisServicesSummarySchema>

export function navisPointFromMinute(r: MinuteRow): NavisPointDto {
	return {
		requestsPerMin: r.navisRequestsPerMin,
		errors5xxPerMin: r.navisErrors5xxPerMin,
		latencyP95Ms: r.navisLatencyP95Ms,
		eventLoopDelayP99Ms: r.navisEventLoopDelayP99Ms,
		realtimeConnections: r.navisRealtimeConnections,
		processRssBytes: r.navisProcessRssBytes,
		dbSizeBytes: r.navisDbSizeBytes,
		positionsTableBytes: r.navisPositionsTableBytes,
		dbConnections: r.navisDbConnections,
		dbMaxConnections: r.navisDbMaxConnections,
		positionsPerMin: r.navisPositionsPerMin,
		services: r.navisServices,
	}
}

type SnapshotRow = typeof instanceStatsSnapshots.$inferSelect

export function navisPointFromSnapshot(r: SnapshotRow): NavisPointDto {
	return {
		requestsPerMin: r.navisRequestsPerMinAvg,
		errors5xxPerMin: r.navisErrors5xxPerMinAvg,
		latencyP95Ms: r.navisLatencyP95MsMax,
		eventLoopDelayP99Ms: r.navisEventLoopDelayP99MsMax,
		realtimeConnections: r.navisRealtimeConnectionsMax,
		processRssBytes: r.navisProcessRssBytesMax,
		dbSizeBytes: r.navisDbSizeBytesMax,
		positionsTableBytes: r.navisPositionsTableBytesMax,
		dbConnections: r.navisDbConnectionsMax,
		dbMaxConnections: r.navisDbMaxConnectionsMax,
		positionsPerMin: r.navisPositionsPerMinAvg,
		services: r.navisServicesMax,
	}
}

export function summarizeNavisServices(
	points: NavisPointDto[],
	configured: boolean,
): NavisServicesSummary {
	const withServices = points.flatMap((p) => (p.services ? [p.services] : []))
	const latest = withServices[withServices.length - 1]
	if (!latest) return { configured, available: false, restarts: {}, total: null }
	const names = new Set(withServices.flatMap((s) => Object.keys(s)))
	const restarts: Record<string, number> = {}
	for (const name of names) {
		restarts[name] = restartsInSeries(
			withServices.flatMap((s) => (s[name] ? [s[name].restartCount] : [])),
		)
	}
	return { configured, available: true, restarts, total: sumServices(latest) }
}
