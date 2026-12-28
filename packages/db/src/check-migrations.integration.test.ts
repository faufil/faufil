import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, afterEach, describe, expect, it } from 'vitest'

import {
	checkMigrations,
	countAppliedMigrations,
	countExpectedMigrations,
} from './check-migrations'
import { pool } from './db'

// Builds a throwaway migrations dir with only the one file `checkMigrations` actually reads
// (`meta/_journal.json`) — enough to control the "expected" side of the comparison without
// touching this package's real `migrations/` dir, which CI's `db:migrate` step depends on.
async function createFakeMigrationsDir(entryCount: number): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), 'navis-migrations-check-'))
	await mkdir(join(dir, 'meta'))
	const entries = Array.from({ length: entryCount }, (_, idx) => ({ idx, tag: `fake_${idx}` }))
	await writeFile(join(dir, 'meta', '_journal.json'), JSON.stringify({ entries }))
	return dir
}

const tempDirs: Array<string> = []

afterEach(async () => {
	await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

afterAll(async () => {
	await pool.end()
})

describe('countExpectedMigrations', () => {
	it("reads this package's real migrations journal (sanity check for the 'up to date' scenario below)", () => {
		expect(countExpectedMigrations()).toBeGreaterThan(0)
	})
})

describe('checkMigrations', () => {
	it('is ok when the database is up to date (real migrations dir, real applied count)', async () => {
		// CI runs `db:migrate` before `pnpm test` (see .github/workflows/ci.yml), and local
		// dev DBs are expected to be migrated too — so the real migrations dir and the real
		// applied count in whatever database DATABASE_URL points to should already match.
		const result = await checkMigrations({ pool })
		expect(result.applied).toBe(result.expected)
		expect(result.ok).toBe(true)
	})

	it('fails when fewer migrations are applied than expected, reporting both counts', async () => {
		const applied = await countAppliedMigrations(pool)
		const migrationsDir = await createFakeMigrationsDir(applied + 3)
		tempDirs.push(migrationsDir)

		const result = await checkMigrations({ pool, migrationsDir })
		expect(result).toEqual({ expected: applied + 3, applied, ok: false })
	})

	// Decision: a database migrated further than the checked-out
	// commit's local migration files (e.g. checking out an older commit against a database a
	// newer commit already migrated) is a legitimate no-op, not a failure — there is nothing
	// pending to apply, so there's nothing to warn about.
	it('is a no-op (not a failure) when more migrations are applied than the checked-out commit expects', async () => {
		const applied = await countAppliedMigrations(pool)
		const migrationsDir = await createFakeMigrationsDir(Math.max(applied - 1, 0))
		tempDirs.push(migrationsDir)

		const result = await checkMigrations({ pool, migrationsDir })
		expect(result.ok).toBe(true)
	})
})

describe('countAppliedMigrations', () => {
	it('treats a never-migrated database (no drizzle.__drizzle_migrations table) as 0 applied, not an error', async () => {
		const fakePool = {
			query: () => {
				throw Object.assign(new Error('relation "drizzle.__drizzle_migrations" does not exist'), {
					code: '42P01',
				})
			},
		}
		expect(await countAppliedMigrations(fakePool)).toBe(0)
	})
})
