// The automatic History-anonymization sweep, run as a standalone
// process. Same operational shape as purge-device-debug-logs.ts: there is no
// in-process scheduler in apps/api today, so the intended deployment
// is an EXTERNAL scheduler invoking this script daily — a Kubernetes CronJob
// reusing the api image, or a host cron.
//
//   pnpm --filter @faufil/api sweep:operation-history-retention
// In prod, via the running pod's env/secrets/DB (no new network surface):
//   kubectl exec deploy/api -n navis -- pnpm --filter @faufil/api sweep:operation-history-retention
//
// The sweeps live in @faufil/shared; this file invokes, reports, closes the pool. Its
// stdout is the platform-level trace (`kubectl logs`), never an Operation's Journal.

import { pool } from '@faufil/db'
import {
	purgeStaleDetectedDevices,
	sweepExpiredOperationHistory,
	sweepExpiredTrialOrganizations,
} from '@faufil/shared'

async function main(): Promise<void> {
	const { scanned, anonymized, caughtUp } = await sweepExpiredOperationHistory()
	console.log(
		`[sweep:operation-history-retention] scanned ${scanned} eligible operation(s), anonymized ${anonymized}, caught up ${caughtUp} already anonymized operation(s)`,
	)
	// Essais clôturés depuis 180 jours ; Appareils détectés, 7 jours.
	const trial = await sweepExpiredTrialOrganizations()
	console.log(
		`[sweep:operation-history-retention] scanned ${trial.scanned} trial organization(s), deleted ${trial.deleted}`,
	)
	const detected = await purgeStaleDetectedDevices()
	console.log(`[sweep:operation-history-retention] erased ${detected} detected device(s)`)
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error('[sweep:operation-history-retention] failed', error)
		await pool.end()
		process.exit(1)
	})
