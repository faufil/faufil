// The 30-day retention purge for uploaded device debug logs,
// run as a standalone process. There is no in-process scheduler in apps/api today
// (the rate limiter's single-replica assumption is the same reason a
// long-lived setInterval was not added here); the intended deployment is an EXTERNAL
// scheduler invoking this script daily — a Kubernetes CronJob reusing the api image, or
// a host cron — the same operational shape as the other standalone scripts in this dir.
//
//   pnpm --filter @faufil/api purge:device-debug-logs
//
// In prod, via the running pod's env/secrets/DB (no new network surface):
//   kubectl exec deploy/api -n navis -- pnpm --filter @faufil/api purge:device-debug-logs
//
// The purge itself (the pure, tested delete) lives in @faufil/shared; this file is only
// the process wrapper — invoke, report, close the pool, exit.

import { pool } from '@faufil/db'
import { purgeExpiredDeviceDebugLogs } from '@faufil/shared'

async function main(): Promise<void> {
	const deleted = await purgeExpiredDeviceDebugLogs()
	console.log(`[purge:device-debug-logs] deleted ${deleted} expired row(s)`)
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error('[purge:device-debug-logs] failed', error)
		await pool.end()
		process.exit(1)
	})
