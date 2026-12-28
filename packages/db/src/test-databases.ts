import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'

import { connect } from './db-connection'
import { warmAssetPositionHistoryChunks } from './warm-asset-position-history-chunk'
import { warmPositionsChunks } from './warm-positions-chunk'

// One database per vitest process, so a test suite can run its files in parallel.
//
// Every file used to hit the one `DATABASE_URL` database, which forced `@faufil/shared` down
// to a single fork: Postgres deadlocks (40P01) between files writing the same
// tables, and `purgeAllPositionHistory` truncating `positions` instance-wide under a
// neighbour's feet. A private database per process removes both causes.
//
// The copies come from a template database, migrated once with the TimescaleDB chunks
// warmed, then cloned with `CREATE DATABASE … TEMPLATE` (a file copy: far cheaper than
// migrating each one, and the chunks come along). The template is never `DATABASE_URL`
// itself, which a dev server may hold open, and Postgres refuses to copy a database that
// has another connection.
//
// The template's name carries a hash of the migrations (journal and SQL). Several worktrees share
// one local Postgres, each with its own migrations: a branch whose migration has an older
// journal `when` than one a sibling already applied would see it silently skipped
// (drizzle's high-water mark) in a shared template. One template per migration set avoids
// that, as it does reusing an old schema after a migration's SQL was edited in place.
// An unused template is dropped after a week.

const MIGRATIONS_DIR = join(__dirname, '../migrations')
// Serializes every template operation across concurrent runs (worktrees, packages).
const TEMPLATE_LOCK_KEY = 1_699_001
const STALE_TEMPLATE_MS = 7 * 24 * 60 * 60 * 1000
const STALE_WORKER_MS = 24 * 60 * 60 * 1000

export function withDatabase(url: string, database: string): string {
	const parsed = new URL(url)
	parsed.pathname = `/${database}`
	return parsed.toString()
}

export function databaseName(url: string): string {
	return decodeURIComponent(new URL(url).pathname.slice(1))
}

function migrationsHash(): string {
	const hash = createHash('sha256')
	hash.update(readFileSync(join(MIGRATIONS_DIR, 'meta/_journal.json')))
	for (const file of readdirSync(MIGRATIONS_DIR)
		.filter((name) => name.endsWith('.sql'))
		.sort()) {
		hash.update(file).update(readFileSync(join(MIGRATIONS_DIR, file)))
	}
	return hash.digest('hex').slice(0, 10)
}

function quote(identifier: string): string {
	return `"${identifier.replaceAll('"', '""')}"`
}

async function createIfMissing(admin: Client, name: string): Promise<void> {
	const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])
	if (!rowCount) await admin.query(`CREATE DATABASE ${quote(name)}`)
}

// Each database this module creates is stamped with its last use, so a later run can
// drop what a crashed run or an old branch left behind. The stamp is also the only proof
// a database is ours: one without it is never dropped, whatever its name (a database
// someone made by hand under a matching name was lost that way once).
const STAMP = 'navis-vitest-db '

async function stamp(admin: Client, name: string): Promise<void> {
	await admin.query(`COMMENT ON DATABASE ${quote(name)} IS '${STAMP}${new Date().toISOString()}'`)
}

async function dropStale(
	admin: Client,
	prefix: string,
	keep: string,
	maxAge: number,
): Promise<void> {
	const { rows } = await admin.query<{ datname: string; stamp: string }>(
		`SELECT datname, shobj_description(oid, 'pg_database') AS stamp
		   FROM pg_database
		  WHERE starts_with(datname, $1) AND datname <> $2
		    AND starts_with(shobj_description(oid, 'pg_database'), $3)`,
		[prefix, keep, STAMP],
	)
	for (const { datname, stamp: lastUse } of rows) {
		const usedAt = Date.parse(lastUse.slice(STAMP.length))
		if (Number.isNaN(usedAt) || Date.now() - usedAt > maxAge) {
			await admin.query(`DROP DATABASE IF EXISTS ${quote(datname)} WITH (FORCE)`)
		}
	}
}

async function refreshTemplate(baseUrl: string, template: string): Promise<void> {
	const connection = connect(withDatabase(baseUrl, template))
	try {
		await migrate(connection.db, { migrationsFolder: MIGRATIONS_DIR })
		await warmPositionsChunks(new Date(), connection)
		await warmAssetPositionHistoryChunks(new Date(), connection)
	} finally {
		await connection.pool.end()
	}
}

export interface WorkerDatabases {
	urls: string[]
	drop(): Promise<void>
}

/**
 * Creates `count` fresh databases, migrated and with the chunks warmed, next to the one
 * `baseUrl` names. `urls[i]` is for the vitest process whose `VITEST_POOL_ID` is `i + 1`.
 */
export async function createWorkerDatabases(
	baseUrl: string,
	count: number,
): Promise<WorkerDatabases> {
	const base = databaseName(baseUrl)
	const template = `${base}_vitest_tpl_${migrationsHash()}`
	const workerPrefix = `${base}_vitest_w_`
	const run = `${process.pid}_${Math.random().toString(36).slice(2, 6)}`
	const workers = Array.from({ length: count }, (_, i) => `${workerPrefix}${run}_${i + 1}`)

	const admin = new Client({ connectionString: withDatabase(baseUrl, 'postgres') })
	await admin.connect()
	try {
		await admin.query('SELECT pg_advisory_lock($1)', [TEMPLATE_LOCK_KEY])
		try {
			await createIfMissing(admin, template)
			await refreshTemplate(baseUrl, template)
			await stamp(admin, template)
			await dropStale(admin, `${base}_vitest_tpl_`, template, STALE_TEMPLATE_MS)
			await dropStale(admin, workerPrefix, '', STALE_WORKER_MS)
			for (const worker of workers) {
				await admin.query(`CREATE DATABASE ${quote(worker)} TEMPLATE ${quote(template)}`)
				await stamp(admin, worker)
			}
		} finally {
			await admin.query('SELECT pg_advisory_unlock($1)', [TEMPLATE_LOCK_KEY])
		}
	} finally {
		await admin.end()
	}

	return {
		urls: workers.map((worker) => withDatabase(baseUrl, worker)),
		async drop() {
			const cleanup = new Client({ connectionString: withDatabase(baseUrl, 'postgres') })
			await cleanup.connect()
			try {
				for (const worker of workers) {
					await cleanup.query(`DROP DATABASE IF EXISTS ${quote(worker)} WITH (FORCE)`)
				}
			} finally {
				await cleanup.end()
			}
		},
	}
}
