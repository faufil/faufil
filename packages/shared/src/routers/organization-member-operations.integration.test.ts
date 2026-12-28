import { db, operationMembers, pool } from '@faufil/db'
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

// The "Opérations" column of the Personnes page: the Organization's own
// Operations where the person is a Participant, never another Organization's.
describe('organizationMember.list operations', () => {
	it("gives each member the Organization's Operations they take part in, by name", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const otherOrg = await createOrganizationAs(adminCtx)
		const caller = createCaller(adminCtx)
		const createOperation = (name: string, owningOrganizationId: string) =>
			caller.operation.create({ name, owningOrganizationId, type: 'REAL' })

		const bravo = await createOperation('Bravo', org.id)
		const alpha = await createOperation('Alpha', org.id)
		const elsewhere = await createOperation('Ailleurs', otherOrg.id)

		const { userId: memberUserId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, memberUserId, 'MEMBER')
		const { userId: idleUserId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, idleUserId, 'MEMBER')
		await db.insert(operationMembers).values(
			[bravo, elsewhere].map((operation) => ({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId: memberUserId,
				organizationId: org.id,
				role: 'MEMBER' as const,
			})),
		)

		const members = await caller.organizationMember.list({ organizationId: org.id })
		const operationsOf = (userId: string) => members.find((m) => m.userId === userId)?.operations
		const admin = members.find((m) => m.role === 'ADMIN')

		expect(admin?.operations).toEqual([
			{ id: alpha.id, name: 'Alpha' },
			{ id: bravo.id, name: 'Bravo' },
		])
		expect(operationsOf(memberUserId)).toEqual([{ id: bravo.id, name: 'Bravo' }])
		expect(operationsOf(idleUserId)).toEqual([])
	})
})
