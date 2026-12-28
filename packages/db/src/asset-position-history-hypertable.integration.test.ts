import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { auth } from './auth'
import { runChunkOpBehindOperationsBarrier } from './chunk-op-behind-operations-barrier'
import { db, pool } from './db'
import { LATE_REPORT_CAPTURED_AT } from './late-report-captured-at'
import {
	assetPositionHistory,
	assetStatusDefinitions,
	assetTypes,
	assets,
	operations,
	organizations,
} from './schema'

// `asset_position_history` became a TimescaleDB hypertable (partitioned on `captured_at`,
// 1-day chunks, compression beyond 7 days, no retention policy). These assert the DB-level
// configuration directly (`timescaledb_information.*`), since none of it is expressible in
// Drizzle's schema DSL and a regression here would only ever surface as "the table grew unbounded
// again" months later. See migration 0076_common_typhoid_mary.sql and the ticket.

async function createOrganization() {
	const email = `history-hypertable-${crypto.randomUUID()}@example.test`
	const signUpResult = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'History Test User' },
	})
	const authOrg = await auth.api.createOrganization({
		body: { name: 'History Org', slug: crypto.randomUUID(), userId: signUpResult.user.id },
	})
	if (!authOrg) throw new Error('createOrganization returned null')
	const id = generateId()
	await db.insert(organizations).values({
		id,
		betterAuthOrganizationId: authOrg.id,
		name: 'History Org',
		tag: `HH-${crypto.randomUUID()}`,
	})
	return id
}

async function createAsset() {
	const organizationId = await createOrganization()
	const operationId = generateId()
	await db.insert(operations).values({
		id: operationId,
		name: 'History Op',
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
	const assetTypeId = generateId()
	await db
		.insert(assetTypes)
		.values({ id: assetTypeId, operationId, name: 'Véhicule', profile: 'vehicle', icon: 'Car' })
	const statusId = generateId()
	await db
		.insert(assetStatusDefinitions)
		.values({ id: statusId, operationId, label: 'active', color: '#00ff00' })
	const assetId = generateId()
	await db
		.insert(assets)
		.values({ id: assetId, name: 'Balise 1', assetTypeId, organizationId, operationId, statusId })
	return { assetId, operationId }
}

describe('asset_position_history hypertable', () => {
	it('is a hypertable partitioned on captured_at with 1-day chunks', async () => {
		const { rows } = await pool.query(
			`SELECT column_name, time_interval FROM timescaledb_information.dimensions
			  WHERE hypertable_name = 'asset_position_history'`,
		)
		expect(rows).toHaveLength(1)
		expect(rows[0].column_name).toBe('captured_at')
		// `pg` parses an `interval` column into a `PostgresInterval` object, not a
		// string — `{ days: 1 }` is `1 day`.
		expect(rows[0].time_interval).toMatchObject({ days: 1 })
	})

	it('compresses segmented by asset_id and ordered by captured_at desc', async () => {
		const { rows } = await pool.query(
			`SELECT attname, segmentby_column_index, orderby_column_index, orderby_asc
			   FROM timescaledb_information.compression_settings
			  WHERE hypertable_name = 'asset_position_history'
			  ORDER BY attname`,
		)
		const segmentBy = rows.find((r) => r.segmentby_column_index !== null)
		const orderBy = rows.find((r) => r.orderby_column_index !== null)
		expect(segmentBy?.attname).toBe('asset_id')
		expect(orderBy?.attname).toBe('captured_at')
		expect(orderBy?.orderby_asc).toBe(false)
	})

	it('has a compression policy at 7 days and no retention policy', async () => {
		const { rows } = await pool.query(
			`SELECT proc_name, config FROM timescaledb_information.jobs
			  WHERE hypertable_name = 'asset_position_history'`,
		)
		const compressionJobs = rows.filter((r) => r.proc_name === 'policy_compression')
		const retentionJobs = rows.filter((r) => r.proc_name === 'policy_retention')
		expect(compressionJobs).toHaveLength(1)
		expect(compressionJobs[0].config.compress_after).toBe('7 days')
		// Decision 4 of the ticket — deliberately no retention job. Not an oversight.
		expect(retentionJobs).toHaveLength(0)
	})

	it('accepts a report several days late even once its chunk is compressed (no retention/rejection)', async () => {
		const { assetId, operationId } = await createAsset()
		const capturedAt = LATE_REPORT_CAPTURED_AT // chunk pre-created by the global setup

		await db.insert(assetPositionHistory).values({
			id: generateId(),
			assetId,
			operationId,
			lat: 48.85,
			lon: 2.35,
			capturedAt,
			computedAt: capturedAt,
		})

		const { rows: chunkRows } = await pool.query(
			`SELECT show_chunks AS chunk FROM show_chunks('asset_position_history', older_than => $1::timestamptz, newer_than => $2::timestamptz)`,
			['2025-01-11T00:00:00Z', '2025-01-09T00:00:00Z'],
		)
		expect(chunkRows).toHaveLength(1)
		await runChunkOpBehindOperationsBarrier(
			'SELECT compress_chunk($1, if_not_compressed => true)',
			[chunkRows[0].chunk],
		)

		// A catch-up reading for the same window, landing after the chunk is already
		// compressed — the exact scenario decision 3 of the ticket relies on being
		// possible (supported since TimescaleDB 2.11, here on 2.28.3).
		const lateCapturedAt = new Date('2025-01-10T18:00:00Z')
		await expect(
			db.insert(assetPositionHistory).values({
				id: generateId(),
				assetId,
				operationId,
				lat: 48.86,
				lon: 2.36,
				capturedAt: lateCapturedAt,
				computedAt: new Date(),
			}),
		).resolves.not.toThrow()

		const { rows: countRows } = await pool.query(
			'SELECT count(*)::int AS count FROM asset_position_history WHERE asset_id = $1',
			[assetId],
		)
		expect(countRows[0].count).toBe(2)

		await runChunkOpBehindOperationsBarrier('SELECT decompress_chunk($1, if_compressed => true)', [
			chunkRows[0].chunk,
		])
		await pool.query('DELETE FROM asset_position_history WHERE asset_id = $1', [assetId])
	})
})

afterAll(async () => {
	await pool.end()
})
