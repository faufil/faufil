import { readFileSync } from 'node:fs'

import { assignments, db, eq, poiAssignments, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

// The migration ends the duplicates two simultaneous gestures left in a live
// database, then adds the indexes. Run here against duplicates put back by hand, since
// the real `db:migrate` ran it on an empty set.
const MIGRATION_SQL = readFileSync(
	new URL('../../../db/migrations/0127_one_active_assignment_and_dispatch.sql', import.meta.url),
	'utf8',
)

const INDEXES = [
	'assignments_one_active_per_user_uidx',
	'poi_assignments_one_active_per_asset_uidx',
]

async function runMigration() {
	for (const statement of MIGRATION_SQL.split('--> statement-breakpoint')) {
		await pool.query(statement)
	}
}

afterAll(async () => {
	await pool.end()
})

describe('migration 0127 — one active Affectation and Dépêche', () => {
	it('keeps the most recent duplicate active, ends the others, and adds the indexes', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const poiTypeId = await defaultPoiTypeId(ctx, operation.id)
		const poi = await createCaller(ctx).poi.create({
			operationId: operation.id,
			name: 'A',
			poiTypeId,
			lat: 48.85,
			lon: 2.35,
		})

		const at = (minutes: number) => new Date(Date.UTC(2026, 11, 25, 10, minutes))
		const older = crypto.randomUUID()
		const newer = crypto.randomUUID()
		const olderDispatch = crypto.randomUUID()
		const newerDispatch = crypto.randomUUID()

		for (const name of INDEXES) await pool.query(`DROP INDEX ${name}`)
		try {
			await db.insert(assignments).values([
				{ id: older, operationId: operation.id, userId, assetId: asset.id, startedAt: at(0) },
				{ id: newer, operationId: operation.id, userId, assetId: asset.id, startedAt: at(5) },
			])
			await db.insert(poiAssignments).values([
				{
					id: newerDispatch,
					operationId: operation.id,
					poiId: poi.id,
					assetId: asset.id,
					startedAt: at(5),
				},
				{
					id: olderDispatch,
					operationId: operation.id,
					poiId: poi.id,
					assetId: asset.id,
					startedAt: at(0),
				},
			])

			await runMigration()
		} finally {
			for (const name of INDEXES) {
				const [table, columns] = name.startsWith('assignments')
					? ['assignments', 'operation_id, user_id']
					: ['poi_assignments', 'asset_id']
				await pool.query(
					`CREATE UNIQUE INDEX IF NOT EXISTS ${name} ON ${table} (${columns}) WHERE ended_at IS NULL`,
				)
			}
		}

		const endedAt = async (table: typeof assignments | typeof poiAssignments, id: string) => {
			const [row] = await db.select().from(table).where(eq(table.id, id))
			return row?.endedAt ?? null
		}
		expect(await endedAt(assignments, newer)).toBeNull()
		expect(await endedAt(assignments, older)).not.toBeNull()
		expect(await endedAt(poiAssignments, newerDispatch)).toBeNull()
		expect(await endedAt(poiAssignments, olderDispatch)).not.toBeNull()

		// The index now refuses a second active Affectation.
		await expect(
			db
				.insert(assignments)
				.values({ id: crypto.randomUUID(), operationId: operation.id, userId, assetId: asset.id }),
		).rejects.toThrow()
	})
})
