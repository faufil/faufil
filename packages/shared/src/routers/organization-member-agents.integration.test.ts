import { agents, db, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// An Agent never satisfies the last-Admin rule, though it stays among the
// "other members" that make it apply.
describe('organizationMember last-Admin guard and Agents', () => {
	async function addAgentAdmin(betterAuthOrganizationId: string): Promise<string> {
		const { userId } = await signUpAndAuthenticate()
		await db.insert(agents).values({ userId })
		await addOrganizationMember(betterAuthOrganizationId, userId, 'ADMIN')
		return userId
	}

	it('refuses to remove or demote the only human Admin when an Agent is Admin', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		await addAgentAdmin(org.betterAuthOrganizationId)

		await expect(
			createCaller(adminCtx).organizationMember.updateRole({
				organizationId: org.id,
				userId: adminUserId,
				role: 'EDITOR',
			}),
		).rejects.toMatchObject({ code: 'CONFLICT' })
		await expect(
			createCaller(adminCtx).organizationMember.remove({
				organizationId: org.id,
				userId: adminUserId,
			}),
		).rejects.toMatchObject({ code: 'CONFLICT' })
	})

	it('lets the human Admin leave once the Agent is removed', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const agentUserId = await addAgentAdmin(org.betterAuthOrganizationId)

		await createCaller(adminCtx).organizationMember.remove({
			organizationId: org.id,
			userId: agentUserId,
		})
		await createCaller(adminCtx).organizationMember.remove({
			organizationId: org.id,
			userId: adminUserId,
		})
	})

	it('never refuses to demote or remove an Agent Admin', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const agentUserId = await addAgentAdmin(org.betterAuthOrganizationId)

		await createCaller(adminCtx).organizationMember.updateRole({
			organizationId: org.id,
			userId: agentUserId,
			role: 'EDITOR',
		})
		await createCaller(adminCtx).organizationMember.remove({
			organizationId: org.id,
			userId: agentUserId,
		})
	})
})
