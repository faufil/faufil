import { pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// Kept in its own file rather than growing
// operation.integration.test.ts (the check-file-size.mjs ratchet); same
// stamped-once precedent operation.integration.test.ts already exercises for
// `activatedAt`, mirrored here for CLOSED.
describe('operation router — closedAt', () => {
	it('stamps closedAt the first time status transitions to CLOSED, and never overwrites it afterward', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Closure Timestamp Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		expect(operation.closedAt).toBeNull()

		const closed = await caller.operation.update({ id: operation.id, status: 'CLOSED' })
		expect(closed.closedAt).not.toBeNull()
		const firstClosedAt = closed.closedAt

		// A later update that re-sends status: 'CLOSED' without leaving CLOSED in
		// between must not move closedAt — it marks when this closure started.
		await new Promise((resolve) => setTimeout(resolve, 5))
		const renamed = await caller.operation.update({
			id: operation.id,
			name: 'Renamed',
			status: 'CLOSED',
		})
		expect(renamed.closedAt).toEqual(firstClosedAt)
	})

	it('resets closedAt to null on reopen, then restamps it fresh on the next closure', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const operation = await caller.operation.create({
			name: 'Reopen Timestamp Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const firstClose = await caller.operation.update({ id: operation.id, status: 'CLOSED' })
		expect(firstClose.closedAt).not.toBeNull()

		// The retention sweep anchors on closedAt — if a reopen left
		// it pinned to the first closure, a reopen-then-reclose would anonymize
		// History on the *first* closure's schedule instead of the second's.
		const reopened = await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		expect(reopened.closedAt).toBeNull()

		await new Promise((resolve) => setTimeout(resolve, 5))
		const secondClose = await caller.operation.update({ id: operation.id, status: 'CLOSED' })
		expect(secondClose.closedAt).not.toBeNull()
		expect(secondClose.closedAt).not.toEqual(firstClose.closedAt)
	})
})
