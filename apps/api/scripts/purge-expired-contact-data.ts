// La suppression à 180 jours des demandes d'essai et des retours, lancée chaque jour par
// la CronJob `purge-expired-contact-data` (ou le scheduler auto-hébergé). Même forme que
// `purge-device-debug-logs.ts`. Les deux tables sont purgées même si l'une échoue, et le
// processus sort alors en erreur.
//
//   pnpm --filter @faufil/api purge:expired-contact-data

import { pool } from '@faufil/db'
import { purgeExpiredFeedback, purgeExpiredTrialInvites } from '@faufil/shared'

const PURGES = [
	{ table: 'organization_provisioning_invites', run: () => purgeExpiredTrialInvites() },
	{ table: 'feedback', run: () => purgeExpiredFeedback() },
]

async function main(): Promise<boolean> {
	let ok = true
	for (const { table, run } of PURGES) {
		try {
			const deleted = await run()
			console.log(`[purge:expired-contact-data] ${table}: deleted ${deleted} expired row(s)`)
		} catch (error) {
			ok = false
			console.error(`[purge:expired-contact-data] ${table}: failed`, error)
		}
	}
	return ok
}

main()
	.then(async (ok) => {
		await pool.end()
		process.exit(ok ? 0 : 1)
	})
	.catch(async (error) => {
		console.error('[purge:expired-contact-data] failed', error)
		await pool.end()
		process.exit(1)
	})
