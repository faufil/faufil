import { and, count, db, eq, logEntries, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('operationJoinLink rows', () => {
	it('counts distinct people who joined through a link, and names its creator', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Joined Count Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const link = await createCaller(adminCtx).operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})
		expect(link.joinedCount).toBe(0)
		expect(link.createdByName).toBe(adminCtx.session?.user.name)

		const { ctx: firstCtx } = await signUpAndAuthenticate()
		const { ctx: secondCtx } = await signUpAndAuthenticate()
		await createCaller(firstCtx).operationJoinLink.join({ id: link.id })
		await createCaller(firstCtx).operationJoinLink.join({ id: link.id })
		await createCaller(secondCtx).operationJoinLink.join({ id: link.id })

		// The Journal write is not awaited by `join`: wait for all three entries.
		await waitFor(async () => {
			const [row] = await db
				.select({ value: count() })
				.from(logEntries)
				.where(
					and(eq(logEntries.code, 'OPERATION_JOIN_LINK_JOINED'), eq(logEntries.targetId, link.id)),
				)
			return row && row.value === 3 ? row : undefined
		})

		const [listed] = await createCaller(adminCtx).operationJoinLink.list({
			operationId: operation.id,
		})
		expect(listed?.joinedCount).toBe(2)

		const revoked = await createCaller(adminCtx).operationJoinLink.revoke({ id: link.id })
		expect(revoked.joinedCount).toBe(2)
	})
})
