import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

// The cluster only adds backup copies. Old copies are sorted out on the
// watcher with infra/supervision/trier-sauvegardes.sh. Pure file read, runs in the
// plain unit pass.
const PG_BACKUP_SCRIPT = join(__dirname, '../../../infra/k8s/backup/pg-backup.sh')

function readWithoutComments(path: string): string {
	return readFileSync(path, 'utf-8')
		.split('\n')
		.filter((line) => !/^\s*#/.test(line))
		.join('\n')
}

describe('daily Postgres backup on the cluster', () => {
	it('never removes a copy', () => {
		const script = readWithoutComments(PG_BACKUP_SCRIPT)

		expect(
			/restic\s+forget/.test(script),
			'infra/k8s/backup/pg-backup.sh runs `restic forget` again. The cluster only adds copies: rest-server is --append-only so a compromised cluster cannot erase the history, and a removal there fails with 403 and stops the script before the navis-backup heartbeat. Old copies are sorted out on the watcher with infra/supervision/trier-sauvegardes.sh.',
		).toBe(false)
	})
})
