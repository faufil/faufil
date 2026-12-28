import {
	db,
	eq,
	operationMembers,
	operationPublicLinks,
	organizations,
	pool,
	users,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { getInstanceStats } from '../instance-stats'
import { listInstanceUsers } from '../instance-users'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function setUp(tier?: 'TRIAL') {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	if (tier) await db.update(organizations).set({ tier }).where(eq(organizations.id, org.id))
	const caller = createCaller(ctx)
	const operation = await caller.operation.create({
		name: `Diois ${generateId()}`,
		owningOrganizationId: org.id,
		type: 'TRAINING',
	})
	return { caller, org, operation }
}

async function createLink(caller: ReturnType<typeof createCaller>, operationId: string) {
	const link = await caller.operationPublicLink.create({ operationId, label: 'Mairie de Die' })
	const [row] = await db
		.select({ serviceUserId: operationPublicLinks.serviceUserId, email: users.email })
		.from(operationPublicLinks)
		.innerJoin(users, eq(users.id, operationPublicLinks.serviceUserId))
		.where(eq(operationPublicLinks.id, link.id))
	return { link, email: row?.email as string }
}

async function memberCount(caller: ReturnType<typeof createCaller>, operationId: string) {
	const mine = await caller.operationMember.listMine()
	return mine.find((row) => row.operation.id === operationId)?.operation.memberCount
}

// The service account behind a public link is not a person.
describe('public link service account in the counts of people', () => {
	it('is counted neither in the Operation, nor in the instance, while live and once cut', async () => {
		const { caller, operation } = await setUp()
		const before = await memberCount(caller, operation.id)
		expect(before).toBe(1)
		const statsBefore = await getInstanceStats()

		const { link, email } = await createLink(caller, operation.id)
		const check = async () => {
			expect(await memberCount(caller, operation.id)).toBe(before)
			const stats = await getInstanceStats()
			expect(stats.users.total).toBe(statsBefore.users.total)
			expect(stats.users.createdLast30Days).toBe(statsBefore.users.createdLast30Days)
			const listed = await listInstanceUsers({ q: email, view: 'all', limit: 10 })
			expect(listed.rows).toEqual([])
			expect(listed.viewCounts?.all).toBe(0)
		}

		await check()
		await caller.operationPublicLink.revoke({ id: link.id })
		await check()
	})

	it('takes no place under the Essai limit of 25 participants', async () => {
		const { caller, org, operation } = await setUp('TRIAL')
		// 24 participants with the creator.
		for (let i = 0; i < 23; i++) {
			const id = generateId()
			await db
				.insert(users)
				.values({ id, name: id, email: `${id}@example.test`, emailVerified: false })
			await db.insert(operationMembers).values({
				id: generateId(),
				operationId: operation.id,
				userId: id,
				organizationId: org.id,
				role: 'MEMBER',
			})
		}
		await createLink(caller, operation.id)

		await caller.operationInvitation.create({
			operationId: operation.id,
			email: `${generateId()}@example.test`,
			role: 'MEMBER',
			organizationId: org.id,
		})
	})
})
