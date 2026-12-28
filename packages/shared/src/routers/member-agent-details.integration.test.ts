import { agents, db, operationMembers, pool } from '@faufil/db'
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

// Member lists carry what replaces an Agent's technical address on screen.
describe('member lists and Agents', () => {
	it("gives an Agent its creator's name in Personnes, and nothing to a person", async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { userId: agentUserId } = await signUpAndAuthenticate()
		await db.insert(agents).values({ userId: agentUserId, createdByUserId: adminUserId })
		await addOrganizationMember(org.betterAuthOrganizationId, agentUserId, 'EDITOR')

		const members = await createCaller(adminCtx).organizationMember.list({
			organizationId: org.id,
		})
		const byId = new Map(members.map((member) => [member.userId, member]))
		expect(byId.get(agentUserId)?.agentCreatedByName).toBe('Router Test User')
		expect(byId.get(adminUserId)?.agentCreatedByName).toBeNull()
	})

	it('gives an Agent its Organization Role in Participants', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const operation = await createCaller(adminCtx).operation.create({
			name: 'Agent Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const { userId: agentUserId } = await signUpAndAuthenticate()
		await db.insert(agents).values({ userId: agentUserId })
		await addOrganizationMember(org.betterAuthOrganizationId, agentUserId, 'EDITOR')
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: agentUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		const members = await createCaller(adminCtx).operationMember.list({
			operationId: operation.id,
		})
		const byId = new Map(members.map((member) => [member.userId, member]))
		expect(byId.get(agentUserId)?.agentOrganizationRole).toBe('EDITOR')
		expect(byId.get(adminUserId)?.agentOrganizationRole).toBeNull()
	})
})
