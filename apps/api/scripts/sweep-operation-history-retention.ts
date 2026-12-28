// The automatic History-anonymization sweep, run as a standalone
// process. Same operational shape as purge-device-debug-logs.ts: there is no
// in-process scheduler in apps/api today, so the intended deployment
// is an EXTERNAL scheduler invoking this script daily — a Kubernetes CronJob
// reusing the api image, or a host cron.
//
//   pnpm --filter @faufil/api sweep:operation-history-retention
//
// In prod, via the running pod's env/secrets/DB (no new network surface):
//   kubectl exec deploy/api -n navis -- pnpm --filter @faufil/api sweep:operation-history-retention
//
// The sweep itself (the pure, tested per-Operation anonymization) lives in
// @faufil/shared; this file is only the process wrapper — invoke, report, close
// the pool, exit. Its stdout ("scanned N, anonymized M") is the platform-level
// trace the issue asks for — visible via `kubectl logs`/the CronJob's Job
// history, same visibility contract as purge-device-debug-logs.ts, deliberately
// not written into any Operation's own Journal (a sweep run isn't an event that
// concerns any one Operation's crew).

import { pool } from '@faufil/db'
import { sweepExpiredOperationHistory, sweepExpiredTrialOrganizations } from '@faufil/shared'

async function main(): Promise<void> {
	const { scanned, anonymized, caughtUp } = await sweepExpiredOperationHistory()
	console.log(
		`[sweep:operation-history-retention] scanned ${scanned} eligible operation(s), anonymized ${anonymized}, caught up ${caughtUp} already anonymized operation(s)`,
	)
	// Même tâche planifiée : Organisations d'essai clôturées depuis 180 jours.
	const trial = await sweepExpiredTrialOrganizations()
	console.log(
		`[sweep:operation-history-retention] scanned ${trial.scanned} trial organization(s), deleted ${trial.deleted}`,
	)
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error('[sweep:operation-history-retention] failed', error)
		await pool.end()
		process.exit(1)
	})
