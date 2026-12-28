import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

// Guards the one relationship in `infra/k8s/postgres.yaml` that decides whether the
// production database is persistent at all: PGDATA must sit strictly INSIDE the path
// the `data` PVC is mounted on.
//
// This is not hypothetical tidiness. From the file's first commit (c4744bbe) until
// 2026-08-28, `postgres.yaml` mounted the PVC on /var/lib/postgresql/data and never set
// PGDATA, so the `timescaledb-ha` image used its own default,
// /home/postgres/pgdata/data — the container's writable layer. The 10Gi PVC was
// mounted, Bound, and empty for 36 days while the whole database lived on ephemeral
// storage. Nothing reported it: the pod was Running, pg_isready passed, the app was
// healthy. A later change recreated the pod for unrelated reasons and every row went with the
// old container — users, organizations, operations, 4.36M positions. `migrate` then
// replayed all 81 migrations onto a blank cluster, so production came back up healthy
// and self-consistent, and the only visible symptom was a 401 on every login.
//
// That is why this test exists rather than a comment. The failure is invisible while
// it is happening and total when it surfaces, it leaves no signal in any probe, and
// the manifest reads perfectly plausibly when it is wrong. Someone (human or agent)
// will eventually touch one of these two paths without the other — same precedent as
// the api `replicas: 1` guard and the migrations-journal `when`-ordering test.
//
// A pure file read against the manifest actually applied in production (no cluster, no
// database) — runs in the plain unit pass.
const POSTGRES_MANIFEST_PATH = join(__dirname, '../../../infra/k8s/postgres.yaml')

// The manifest is heavily commented, and those comments quote the very paths matched
// below (including the bad default this test guards against). Strip them first so the
// prose can never satisfy or break a match.
function readManifestWithoutComments(): string {
	return readFileSync(POSTGRES_MANIFEST_PATH, 'utf-8')
		.split('\n')
		.filter((line) => !/^\s*#/.test(line))
		.join('\n')
}

function readDataDirectoryPaths(): { pgdata: string; mountPath: string } {
	const manifest = readManifestWithoutComments()

	const pgdataMatch = manifest.match(/^\s*-\s*name:\s*PGDATA\s*$\n^\s*value:\s*(\S+)\s*$/m)
	if (!pgdataMatch) {
		throw new Error(
			`No PGDATA env var found on the postgres container in ${POSTGRES_MANIFEST_PATH}. It is not optional: without it the timescaledb-ha image defaults to /home/postgres/pgdata/data, which is the container's ephemeral layer and not the PVC.`,
		)
	}

	const mountMatch = manifest.match(
		/^\s*volumeMounts:\s*$\n(?:^\s*-\s*name:\s*data\s*$\n^\s*mountPath:\s*(\S+)\s*$)/m,
	)
	if (!mountMatch) {
		throw new Error(
			`No mountPath found for the "data" volume on the postgres container in ${POSTGRES_MANIFEST_PATH} — has the volume been renamed or the mount removed?`,
		)
	}

	return { pgdata: pgdataMatch[1], mountPath: mountMatch[1] }
}

describe('infra/k8s/postgres.yaml', () => {
	it('keeps PGDATA strictly inside the mounted PVC', () => {
		const { pgdata, mountPath } = readDataDirectoryPaths()

		expect(
			pgdata.startsWith(`${mountPath}/`),
			`infra/k8s/postgres.yaml sets PGDATA=${pgdata} while the "data" PVC is mounted on ${mountPath}. PGDATA must live inside that mount, otherwise Postgres writes to the container's ephemeral layer and the database is destroyed the next time the pod is recreated — which is exactly what happened on 2026-08-28: 36 days of production data lost, with no probe or alert firing, and a 401 on every login as the only symptom. Read the comments on both fields before changing either.`,
		).toBe(true)
	})

	it('keeps PGDATA a subdirectory of the mount, never the mount root', () => {
		const { pgdata, mountPath } = readDataDirectoryPaths()

		expect(
			pgdata.replace(/\/+$/, ''),
			`infra/k8s/postgres.yaml points PGDATA at the mount root ${mountPath} itself. That does not work: the container runs as uid 1000, the local-path provisioner creates the mount root as root:root 0777, Postgres cannot chown it, and initdb refuses a data directory carrying group or world access. PGDATA must be one level below the mount so Postgres creates it itself, as its own uid, mode 0700.`,
		).not.toBe(mountPath.replace(/\/+$/, ''))
	})
})
