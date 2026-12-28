import { agents, db, instanceManagers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { writeSystemEvent } from '../system-journal'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// (mockup admin-10) — the Actions list puts the Agent badge after an Agent's name.
describe('instanceAdmin.listRecentActions authorIsAgent', () => {
	it('says which rows an Agent wrote', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { userId: agentUserId } = await signUpAndAuthenticate()
		await db.insert(agents).values({ userId: agentUserId })
		const org = await createOrganizationAs(managerCtx)
		const { operation } = await createOperationWithAssetAs(managerCtx, org.id)
		const marker = `agent-${crypto.randomUUID()}`
		for (const actorId of [managerId, agentUserId]) {
			await writeSystemEvent({
				operationId: operation.id,
				actorId,
				code: 'ASSET_UPDATED',
				description: `${marker} ${actorId}`,
				visibility: 'OPERATION',
			})
		}

		const { rows } = await createCaller(managerCtx).instanceAdmin.listRecentActions({
			filter: { q: marker },
			limit: 50,
		})
		const byAuthor = new Map(rows.map((row) => [row.authorId, row.authorIsAgent]))
		expect(byAuthor).toEqual(
			new Map([
				[managerId, false],
				[agentUserId, true],
			]),
		)
	})
})
