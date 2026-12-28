// Purge des pierres tombales de session dont la session
// originale serait de toute façon devenue inerte par expiration naturelle. Même
// forme que `purge-device-debug-logs.ts` : pas de scheduler
// in-process dans apps/api, l'exécution attendue est un scheduler externe (une
// CronJob Kubernetes réutilisant l'image api, ou un cron hôte) :
// infra/k8s/purge-session-tombstones-cronjob.yaml.
//
//   pnpm --filter @faufil/api purge:session-tombstones
//
// En prod, via le pod déjà déployé (aucune nouvelle surface réseau) :
//   kubectl exec deploy/api -n navis -- pnpm --filter @faufil/api purge:session-tombstones
//
// La purge elle-même (la fonction pure, testée) vit dans @faufil/shared ; ce fichier
// n'est que l'enveloppe process : invoquer, rapporter, fermer le pool, sortir.

import { pool } from '@faufil/db'
import { purgeExpiredSessionTombstones } from '@faufil/shared'

async function main(): Promise<void> {
	const deleted = await purgeExpiredSessionTombstones()
	console.log(`[purge:session-tombstones] deleted ${deleted} expired row(s)`)
}

main()
	.then(() => pool.end())
	.then(() => process.exit(0))
	.catch(async (error) => {
		console.error('[purge:session-tombstones] failed', error)
		await pool.end()
		process.exit(1)
	})
