// The hourly instance-wide counter snapshot, run as a standalone
// process. Same operational shape as purge-device-debug-logs.ts: no in-process
// scheduler in apps/api (the deployment assumes a single replica), so an EXTERNAL
// scheduler invokes this script — a Kubernetes CronJob reusing the api image, or a
// host cron.
//
//   pnpm --filter @faufil/api capture:instance-stats-snapshot
//
// In prod, via the running pod's env/secrets/DB (no new network surface):
//   kubectl exec deploy/api -n navis -- pnpm --filter @faufil/api capture:instance-stats-snapshot
//
// The capture itself (the counters query + insert) lives in @faufil/shared; this file
// is only the process wrapper — invoke, report, close the pool, exit.

import { pool } from '@faufil/db'
import { captureInstanceStatsSnapshot } from '@faufil/shared'

async function main(): Promise<void> {
	const capturedAt = new Date()
	await captureInstanceStatsSnapshot(capturedAt)
	console.log(`[capture:instance-stats-snapshot] captured snapshot at ${capturedAt.toISOString()}`)
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error('[capture:instance-stats-snapshot] failed', error)
		await pool.end()
		process.exit(1)
	})
