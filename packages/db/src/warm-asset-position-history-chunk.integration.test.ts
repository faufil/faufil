import { join } from 'node:path'
import { serverConfig } from '@faufil/domain'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { connect } from './db-connection'
import { LATE_REPORT_CAPTURED_AT } from './late-report-captured-at'
import { databaseName, withDatabase } from './test-databases'
import { warmAssetPositionHistoryChunks } from './warm-asset-position-history-chunk'

const baseUrl = serverConfig().databaseUrl
const fresh = `${databaseName(baseUrl)}_warm_history_${Math.random().toString(36).slice(2, 8)}`

// The late-report test inserts a point dated LATE_REPORT_CAPTURED_AT. On a fresh
// database its chunk did not exist yet, so the test created it, cloning the FK to
// `operations` while another file wrote there: deadlock. The warm-up now creates it first.
describe('warmAssetPositionHistoryChunks', () => {
	const admin = new Client({ connectionString: withDatabase(baseUrl, 'postgres') })
	const connection = connect(withDatabase(baseUrl, fresh))

	beforeAll(async () => {
		await admin.connect()
		await admin.query(`CREATE DATABASE "${fresh}"`)
		await migrate(connection.db, { migrationsFolder: join(__dirname, '../migrations') })
	}, 120_000)

	afterAll(async () => {
		await connection.pool.end()
		await admin.query(`DROP DATABASE IF EXISTS "${fresh}" WITH (FORCE)`)
		await admin.end()
	}, 60_000)

	it('creates the late-report chunk on a fresh database, then creates nothing on a second pass', async () => {
		const created = await warmAssetPositionHistoryChunks(new Date(), connection)
		expect(created).toContainEqual(LATE_REPORT_CAPTURED_AT)

		const { rows } = await connection.pool.query<{ count: number }>(
			`SELECT COUNT(*)::int AS count FROM timescaledb_information.chunks
			  WHERE hypertable_name = 'asset_position_history'
			    AND range_start <= $1::timestamptz AND range_end > $1::timestamptz`,
			[LATE_REPORT_CAPTURED_AT.toISOString()],
		)
		expect(rows[0].count).toBe(1)

		expect(await warmAssetPositionHistoryChunks(new Date(), connection)).toEqual([])
	}, 60_000)
})
