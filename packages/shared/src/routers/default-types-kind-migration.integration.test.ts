import { readFileSync } from 'node:fs'

import { and, db, eq, poiTypeTemplates, pool, zoneTypeTemplates } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { createOrganizationAs, signUpAndAuthenticate } from '../testing/router-harness'

// The data migration that gives the existing Organizations' untouched default
// Templates their danger kind. Run here against rows put back in their pre-fix
// state, since the real `db:migrate` already ran it on an empty set.
const MIGRATION_SQL = readFileSync(
	new URL('../../../db/migrations/0121_default_types_kind.sql', import.meta.url),
	'utf8',
)

async function runMigration() {
	for (const statement of MIGRATION_SQL.split('--> statement-breakpoint')) {
		await pool.query(statement)
	}
}

afterAll(async () => {
	await pool.end()
})

describe('migration 0121 — default Types kind and danger', () => {
	it('fixes the untouched default Templates, leaves a renamed or recoloured one alone, and is idempotent', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const ofOrg = (table: typeof zoneTypeTemplates | typeof poiTypeTemplates, name: string) =>
			and(eq(table.organizationId, org.id), eq(table.name, name))

		// Back to the state every Organization created before the fix is in.
		await db
			.update(zoneTypeTemplates)
			.set({ defaultKind: 'information' })
			.where(eq(zoneTypeTemplates.organizationId, org.id))
		await db
			.update(poiTypeTemplates)
			.set({ dangerous: false })
			.where(eq(poiTypeTemplates.organizationId, org.id))
		// An administrator recoloured « Dangereuse » and renamed « Zone dangereuse ».
		await db
			.update(zoneTypeTemplates)
			.set({ strokeColor: '#000000' })
			.where(ofOrg(zoneTypeTemplates, 'Dangereuse'))
		await db
			.update(poiTypeTemplates)
			.set({ name: 'Danger' })
			.where(ofOrg(poiTypeTemplates, 'Zone dangereuse'))

		const snapshot = async () => ({
			zones: Object.fromEntries(
				(
					await db
						.select()
						.from(zoneTypeTemplates)
						.where(eq(zoneTypeTemplates.organizationId, org.id))
				).map((t) => [t.name, t.defaultKind]),
			),
			pois: Object.fromEntries(
				(
					await db
						.select()
						.from(poiTypeTemplates)
						.where(eq(poiTypeTemplates.organizationId, org.id))
				).map((t) => [t.name, t.dangerous]),
			),
		})

		await runMigration()
		const once = await snapshot()
		expect(once.zones).toEqual({
			Interdite: 'interdite',
			Dangereuse: 'information',
			Information: 'information',
		})
		expect(once.pois.Danger).toBe(false)

		await runMigration()
		expect(await snapshot()).toEqual(once)
	})

	it('marks an untouched « Zone dangereuse » Template dangerous', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const where = and(
			eq(poiTypeTemplates.organizationId, org.id),
			eq(poiTypeTemplates.name, 'Zone dangereuse'),
		)
		await db.update(poiTypeTemplates).set({ dangerous: false }).where(where)

		await runMigration()

		const [row] = await db.select().from(poiTypeTemplates).where(where)
		expect(row?.dangerous).toBe(true)
	})
})
