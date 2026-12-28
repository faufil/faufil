import { serverConfig } from '@faufil/domain'
import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createWorkerDatabases, databaseName, withDatabase } from './test-databases'

const baseUrl = serverConfig().databaseUrl
const base = databaseName(baseUrl)

async function databaseExists(admin: Client, name: string): Promise<boolean> {
	const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name])
	return rowCount === 1
}

describe('createWorkerDatabases', () => {
	const admin = new Client({ connectionString: withDatabase(baseUrl, 'postgres') })
	// Named like a leftover worker database, but not stamped by this module.
	const foreign = `${base}_vitest_w_foreign_${Math.random().toString(36).slice(2, 8)}`

	beforeAll(async () => {
		await admin.connect()
		await admin.query(`CREATE DATABASE "${foreign}"`)
	})

	afterAll(async () => {
		await admin.query(`DROP DATABASE IF EXISTS "${foreign}" WITH (FORCE)`)
		await admin.end()
	})

	it('creates migrated databases with the positions chunk, drops them, and never touches a database it did not make', async () => {
		const databases = await createWorkerDatabases(baseUrl, 2)
		expect(databases.urls).toHaveLength(2)
		expect(new Set(databases.urls).size).toBe(2)

		for (const url of databases.urls) {
			const client = new Client({ connectionString: url })
			await client.connect()
			try {
				const { rows } = await client.query<{ count: number }>(
					`SELECT COUNT(*)::int AS count FROM timescaledb_information.chunks
					  WHERE hypertable_name = 'positions'
					    AND range_start <= now() AND range_end > now()`,
				)
				expect(rows[0].count).toBe(1)
			} finally {
				await client.end()
			}
		}

		expect(await databaseExists(admin, foreign)).toBe(true)

		await databases.drop()
		for (const url of databases.urls) {
			expect(await databaseExists(admin, databaseName(url))).toBe(false)
		}
	}, 120_000)
})
