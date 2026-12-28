import { execFileSync } from 'node:child_process'
import path from 'node:path'

// Runs SQL against the dev Postgres. By default through `docker compose`
// from the repository root, so the container name follows the clone's folder.
// In a worktree, compose derives another project name: set PG_CONTAINER to the
// running container's name (`docker ps`), and PG_DATABASE to the database the API under
// test reads (its DATABASE_URL), when it is not `navis`.
const REPO_ROOT = path.resolve(__dirname, '../../..')
const DATABASE = process.env.PG_DATABASE ?? 'navis'
const PSQL_ARGS = ['psql', '-U', 'navis', '-d', DATABASE, '-v', 'ON_ERROR_STOP=1']

/** Runs `sql` and returns psql's unaligned, tuples-only output, trimmed. */
export function psql(sql: string): string {
	const container = process.env.PG_CONTAINER
	const args = container
		? ['exec', container, ...PSQL_ARGS, '-tA', '-c', sql]
		: ['compose', 'exec', '-T', 'postgres', ...PSQL_ARGS, '-tA', '-c', sql]
	try {
		return execFileSync('docker', args, {
			cwd: REPO_ROOT,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe'],
		}).trim()
	} catch (error) {
		const stderr = (error as { stderr?: string }).stderr?.trim() ?? ''
		const target = container
			? `container "${container}" (PG_CONTAINER)`
			: 'the docker compose service "postgres"'
		const hint = 'In a worktree, set PG_CONTAINER to the Postgres container name (docker ps).'
		throw new Error(`psql failed on ${target}: ${stderr}\n${hint}`)
	}
}
