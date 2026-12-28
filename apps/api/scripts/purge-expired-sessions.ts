// Better Auth's own `sessions` table has no purge of its own: 146 110 expired
// rows measured in local dev, never cleaned up because nothing ever invoked one. Same
// standalone-process shape as `purge-session-tombstones.ts`/`purge-device-debug-logs.ts`
// — no in-process scheduler in apps/api today, an EXTERNAL scheduler (Kubernetes
// CronJob reusing the api image, or a host cron) is the intended caller.
//
//   pnpm --filter @faufil/api purge:expired-sessions
//
// In prod, via the running pod's env/secrets/DB (no new network surface):
//   kubectl exec deploy/api -n navis -- pnpm --filter @faufil/api purge:expired-sessions
//
// The purge itself (the pure, tested delete) lives in @faufil/shared; this file is only
// the process wrapper — invoke, report, close the pool, exit.

import { pool } from '@faufil/db'
import { purgeExpiredSessions } from '@faufil/shared'

async function main(): Promise<void> {
	const deleted = await purgeExpiredSessions()
	console.log(`[purge:expired-sessions] deleted ${deleted} expired row(s)`)
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error('[purge:expired-sessions] failed', error)
		await pool.end()
		process.exit(1)
	})
