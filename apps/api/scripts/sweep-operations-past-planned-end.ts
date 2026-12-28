// Closes every Operation whose planned end (`plannedEndAt`) has passed.
// Standalone process, same shape as sweep-operation-history-retention.ts: there is
// no in-process scheduler in apps/api, a Kubernetes CronJob runs it
// every 5 minutes.
//
//   pnpm --filter @faufil/api sweep:operations-planned-end
//
// The sweep itself lives in @faufil/shared; this file only invokes, reports,
// closes the pool and exits non-zero on failure (visible as a Failed Job).

import { pool } from '@faufil/db'
import { sweepOperationsPastPlannedEnd } from '@faufil/shared'

async function main(): Promise<void> {
	const { closed } = await sweepOperationsPastPlannedEnd()
	console.log(`[sweep:operations-planned-end] closed ${closed} operation(s)`)
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error('[sweep:operations-planned-end] failed', error)
		await pool.end()
		process.exit(1)
	})
