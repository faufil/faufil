import { db, operations, pool } from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// Kept in its own file rather than growing operation.integration.test.ts
// (the check-file-size.mjs ratchet).
describe('operation router — list bound', () => {
	it('list stays bounded past Postgres’s bind-parameter limit as the instance grows', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		// Bypasses operation.create's heavy seeding (Asset statuses, default Team,
		// Type Template copies) — this test only cares about attachOperationStats's
		// own `IN (...)` clause not scaling with row count, not about any of that.
		await db.insert(operations).values(
			Array.from({ length: 1000 }, () => ({
				id: generateId(),
				name: 'Bulk Operation',
				owningOrganizationId: org.id,
				type: 'REAL' as const,
			})),
		)

		// Resolving at all is the real assertion (pre-fix, this crashed with
		// Postgres's 08P01 once the instance held enough rows); the exact count
		// pins down that the default limit, not the 1000 just inserted, decides
		// the page size. Scoped (required to read at all) still hits it.
		const all = await caller.operation.list({ owningOrganizationId: org.id })
		expect(all.length).toBe(100)
	})
})
