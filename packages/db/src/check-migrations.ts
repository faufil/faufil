import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Pool } from 'pg'

import { pool } from './db'

const DEFAULT_MIGRATIONS_DIR = join(__dirname, '../migrations')

// The journal is the same source of truth `drizzle-kit migrate` itself reads to know which
// migration files exist — not a second, parallel bookkeeping mechanism.
export function countExpectedMigrations(migrationsDir: string = DEFAULT_MIGRATIONS_DIR): number {
	const journalPath = join(migrationsDir, 'meta/_journal.json')
	const journal = JSON.parse(readFileSync(journalPath, 'utf-8')) as { entries: Array<unknown> }
	return journal.entries.length
}

// drizzle-kit's own applied-migrations ledger (schema `drizzle`, table
// `__drizzle_migrations`) — the same table `drizzle-kit migrate` consults to skip
// already-applied files.
export async function countAppliedMigrations(dbPool: Pick<Pool, 'query'>): Promise<number> {
	try {
		const result = await dbPool.query<{ count: number }>(
			'SELECT COUNT(*)::int AS count FROM drizzle.__drizzle_migrations',
		)
		return result.rows[0].count
	} catch (error) {
		// 42P01 = undefined_table — the target database has never been migrated at all,
		// which is a legitimate 0-applied state, not a script failure.
		if ((error as { code?: string }).code === '42P01') return 0
		throw error
	}
}

export interface MigrationCheckResult {
	expected: number
	applied: number
	ok: boolean
}

export interface CheckMigrationsOptions {
	pool: Pick<Pool, 'query'>
	migrationsDir?: string
}

export async function checkMigrations(
	options: CheckMigrationsOptions,
): Promise<MigrationCheckResult> {
	const expected = countExpectedMigrations(options.migrationsDir)
	const applied = await countAppliedMigrations(options.pool)
	// Only "expected > applied" (a pending migration never ran) is a failure. The reverse —
	// an older checkout compared against a database already migrated by a newer commit —
	// is a legitimate no-op, not an error.
	return { expected, applied, ok: applied >= expected }
}

if (require.main === module) {
	checkMigrations({ pool })
		.then(async ({ expected, applied, ok }) => {
			await pool.end()
			if (ok) {
				console.log(`Migrations up to date: ${applied}/${expected} applied.`)
				process.exit(0)
			}
			console.error(
				`Migration check failed: expected ${expected} migrations, only ${applied} applied.`,
			)
			process.exit(1)
		})
		.catch(async (error) => {
			await pool.end()
			console.error(error)
			process.exit(1)
		})
}
