import {
	assetPositionHistory,
	assets,
	db,
	eq,
	operations,
	organizations,
	pool,
	sql,
} from '@faufil/db'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { deleteOperation } from './operation-deletion'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from './testing/router-harness'

// `operation.delete` failed in production with « tuple decompression limit exceeded »:
// the cascade onto `asset_position_history` decompressed every compressed batch of the
// table, those of other Opérations included. Here the limit drops to 1 inside the
// transaction, so a deletion passes only if it decompresses nothing at all.

afterAll(async () => {
	await pool.end()
})

type Ctx = Awaited<ReturnType<typeof signUpAndAuthenticate>>['ctx']

// A day no other test writes to: its chunk is compressed here without racing anyone
// (files of one vitest process share a database but run one after another).
const COMPRESSED_DAY = '2024-02-14T00:00:00Z'
// More than the cascade's five custom plans: production had 7 Moyens.
const ASSETS_PER_OPERATION = 7

async function createOperation(ctx: Ctx, organizationId: string) {
	const caller = createCaller(ctx)
	const operation = await caller.operation.create({
		name: 'Suppression',
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
	const statuses = await caller.assetStatus.list({ operationId: operation.id })
	const active = statuses.find((status) => status.code === 'active')
	if (!active) throw new Error('active status not seeded')
	const assetTypeId = await defaultAssetTypeId(ctx, operation.id)
	const assetIds = Array.from({ length: ASSETS_PER_OPERATION }, () => crypto.randomUUID())
	await db.insert(assets).values(
		assetIds.map((id, index) => ({
			id,
			name: `Moyen ${index + 1}`,
			organizationId,
			operationId: operation.id,
			assetTypeId,
			statusId: active.id,
		})),
	)
	return { operationId: operation.id, assetIds }
}

// `perAsset` rows per Moyen on the compressed day, plus `recent` rows in today's chunk.
async function seedHistory(operationId: string, assetIds: string[], perAsset: number, recent = 0) {
	await pool.query(
		`INSERT INTO asset_position_history (id, asset_id, operation_id, lat, lon, captured_at, computed_at)
		 SELECT gen_random_uuid(), asset_id, $2, 48.85, 2.35, at, at
		   FROM unnest($1::uuid[]) AS asset_id,
		        LATERAL (SELECT $3::timestamptz + g * interval '1 second' AS at
		                   FROM generate_series(1, $4) AS g
		                 UNION ALL
		                 SELECT now() - g * interval '1 second'
		                   FROM generate_series(1, $5) AS g) AS points`,
		[assetIds, operationId, COMPRESSED_DAY, perAsset, recent],
	)
}

async function compressDay() {
	const { rows } = await pool.query<{ chunk: string }>(
		`SELECT show_chunks AS chunk FROM show_chunks('asset_position_history',
		   older_than => $1::timestamptz + interval '1 day', newer_than => $1::timestamptz)`,
		[COMPRESSED_DAY],
	)
	expect(rows).toHaveLength(1)
	await pool.query('SELECT compress_chunk($1, if_not_compressed => true)', [rows[0].chunk])
	const { rows: compressed } = await pool.query<{ compressed: boolean }>(
		`SELECT is_compressed AS compressed FROM timescaledb_information.chunks
		  WHERE format('%I.%I', chunk_schema, chunk_name) = $1`,
		[rows[0].chunk],
	)
	expect(compressed[0].compressed).toBe(true)
}

async function historyCount(operationId: string): Promise<number> {
	const { rows } = await pool.query<{ count: number }>(
		'SELECT count(*)::int AS count FROM asset_position_history WHERE operation_id = $1',
		[operationId],
	)
	return rows[0].count
}

describe('deleting an Opération with compressed position history', () => {
	let ctx: Ctx
	let organizationId: string
	let other: { operationId: string; assetIds: string[] }
	let target: { operationId: string; assetIds: string[] }

	beforeAll(async () => {
		;({ ctx } = await signUpAndAuthenticate())
		organizationId = (await createOrganizationAs(ctx)).id
		other = await createOperation(ctx, organizationId)
		target = await createOperation(ctx, organizationId)
		await seedHistory(other.operationId, other.assetIds, 300)
		await seedHistory(target.operationId, target.assetIds, 40, 5)
		await compressDay()
	})

	it('deletes it without decompressing a row, history included, and leaves the others alone', async () => {
		await db.transaction(async (tx) => {
			await tx.execute(sql`SET LOCAL timescaledb.max_tuples_decompressed_per_dml_transaction = 1`)
			await deleteOperation(tx, target.operationId)
		})

		const [row] = await db
			.select({ id: operations.id })
			.from(operations)
			.where(eq(operations.id, target.operationId))
		expect(row).toBeUndefined()
		expect(await historyCount(target.operationId)).toBe(0)
		expect(await historyCount(other.operationId)).toBe(300 * ASSETS_PER_OPERATION)
	})

	it('refuses a deletion that skips the history, instead of decompressing the table', async () => {
		await expect(
			db.delete(operations).where(eq(operations.id, other.operationId)),
		).rejects.toThrow()
		expect(await historyCount(other.operationId)).toBe(300 * ASSETS_PER_OPERATION)
	})

	it('deletes a Moyen and its compressed history through asset.delete', async () => {
		const [assetId, ...rest] = other.assetIds
		await createCaller(ctx).asset.delete({ id: assetId })

		const { rows } = await pool.query<{ count: number }>(
			'SELECT count(*)::int AS count FROM asset_position_history WHERE asset_id = $1',
			[assetId],
		)
		expect(rows[0].count).toBe(0)
		expect(await historyCount(other.operationId)).toBe(300 * rest.length)
	})

	it('deletes it through operation.delete', async () => {
		await createCaller(ctx).operation.delete({ id: other.operationId })
		expect(await historyCount(other.operationId)).toBe(0)
	})
})

describe('deleting an Organization with compressed position history', () => {
	it('deletes its Opérations and their history, and leaves another Organization alone', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const deleted = await createOrganizationAs(ctx)
		const kept = await createOrganizationAs(ctx)
		const gone = await createOperation(ctx, deleted.id)
		const stays = await createOperation(ctx, kept.id)
		await seedHistory(gone.operationId, gone.assetIds, 40, 5)
		await seedHistory(stays.operationId, stays.assetIds, 40)
		await compressDay()

		await createCaller(ctx).organization.delete({ id: deleted.id })

		const [row] = await db
			.select({ id: organizations.id })
			.from(organizations)
			.where(eq(organizations.id, deleted.id))
		expect(row).toBeUndefined()
		expect(await historyCount(gone.operationId)).toBe(0)
		expect(await historyCount(stays.operationId)).toBe(40 * ASSETS_PER_OPERATION)
		expect(
			await db
				.select()
				.from(assetPositionHistory)
				.where(eq(assetPositionHistory.assetId, gone.assetIds[0])),
		).toHaveLength(0)
	})
})
