// La suppression à 30 jours des Mesures du téléphone, lancée chaque jour
// par la CronJob `purge-phone-measures` (ou le scheduler auto-hébergé). Même forme que
// `purge-device-debug-logs.ts`.
//
//   pnpm --filter @faufil/api purge:phone-measures

import { pool } from '@faufil/db'
import { purgeExpiredPhoneMeasures } from '@faufil/shared'

async function main(): Promise<void> {
	const deleted = await purgeExpiredPhoneMeasures()
	console.log(`[purge:phone-measures] deleted ${deleted} expired row(s)`)
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error('[purge:phone-measures] failed', error)
		await pool.end()
		process.exit(1)
	})
