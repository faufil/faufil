// dev-only seeding for the Santé e2e: replaces `server_metrics_samples` with an hour of minute
// points, refused under NODE_ENV=production. The API under test samples every minute without
// machine figures (dead node-exporter); the points run LEAD minutes past now so the newest
// stays a seeded one. `alert` puts the memory at 94 %, `stale` ends the points 20 minutes ago.
// One transaction holding the table: a reader never sees a mix or an empty table.
import { db, pool, serverMetricsSamples, sql } from '@faufil/db'
import type { MetricsPoint, NavisPoint } from '@faufil/domain'
import { serverMetricsRow } from '@faufil/shared'

const POINTS = 60
const LEAD = 10
const SCENARIO = process.argv[2] ?? 'normal'
const SHIFT_MIN = SCENARIO === 'stale' ? 30 : 0

async function main(): Promise<void> {
	if (process.env.NODE_ENV === 'production') throw new Error('Refused with NODE_ENV=production.')
	const now = Date.now()
	const rows: ReturnType<typeof serverMetricsRow>[] = []
	for (let i = POINTS; i >= 1; i--) {
		const point: MetricsPoint = {
			capturedAt: new Date(now + (LEAD - i - SHIFT_MIN) * 60_000),
			disks: { '/': { usedBytes: 40e9 + (POINTS - i) * 1e7, totalBytes: 100e9 } },
			memUsedBytes: SCENARIO === 'alert' ? 7.5e9 : 2e9,
			memTotalBytes: 8e9,
			swapUsedBytes: 1e8,
			cpuCoresUsed: 0.5 + ((POINTS - i) % 10) / 10,
			cpuCores: 4,
			load1: 0.8,
			cpuIowaitRatio: 0.02,
			netRxBytesPerSec: 250_000,
			netTxBytesPerSec: 120_000,
		}
		const navis: NavisPoint = {
			requestsPerMin: 180 + (POINTS - i),
			errors5xxPerMin: i === 5 ? 3 : 0,
			latencyP95Ms: 100,
			eventLoopDelayP99Ms: 14,
			realtimeConnections: 12,
			processRssBytes: 420e6,
			dbSizeBytes: 3e9,
			positionsTableBytes: 2e9,
			dbConnections: 18,
			dbMaxConnections: 100,
			positionsPerMin: 600,
			services: {
				api: { memBytes: 420e6, cpuCores: 0.05, restartCount: i > 30 ? 0 : 1 },
				postgres: { memBytes: 1.5e9, cpuCores: 0.3, restartCount: 0 },
			},
		}
		rows.push(serverMetricsRow(point, navis))
	}
	await db.transaction(async (tx) => {
		await tx.execute(sql`LOCK TABLE server_metrics_samples IN EXCLUSIVE MODE`)
		await tx.delete(serverMetricsSamples)
		await tx.insert(serverMetricsSamples).values(rows)
	})
	console.log(JSON.stringify({ points: POINTS, scenario: SCENARIO }))
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error(error)
		await pool.end()
		process.exit(1)
	})
