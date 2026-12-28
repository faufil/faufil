import { db, eq, operationMembers, organizations, pool, users } from '@faufil/db'
import { TRIAL_PARTICIPANT_LIMIT_MESSAGE, generateId } from '@faufil/domain'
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

// An Operation whose creator is its only member, owned by an Organization of `tier`.
async function setup(tier: 'TRIAL' | 'FREE') {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	await db.update(organizations).set({ tier }).where(eq(organizations.id, org.id))
	const caller = createCaller(ctx)
	const operation = await caller.operation.create({
		name: 'Essai',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	return { ctx, org, caller, operation }
}

// Adds `n` already-counted members straight in the DB (cheaper than n sign-ups).
async function addMembers(operationId: string, organizationId: string, n: number, role = 'MEMBER') {
	for (let i = 0; i < n; i++) {
		const id = generateId()
		await db
			.insert(users)
			.values({ id, name: id, email: `${id}@example.test`, emailVerified: false })
		await db
			.insert(operationMembers)
			.values({ id: generateId(), operationId, userId: id, organizationId, role: role as 'MEMBER' })
	}
}

const refused = { code: 'FORBIDDEN', message: TRIAL_PARTICIPANT_LIMIT_MESSAGE }

// Essai : 25 participants au plus par Opération.
describe('Essai participant limit', () => {
	it('refuses the 26th invitation, pending invitations counting, observers not', async () => {
		const { org, caller, operation } = await setup('TRIAL')
		await addMembers(operation.id, org.id, 23) // + creator = 24
		const invite = (email: string, role: 'MEMBER' | 'OBSERVER') =>
			caller.operationInvitation.create({
				operationId: operation.id,
				email,
				role,
				organizationId: role === 'OBSERVER' ? undefined : org.id,
			})

		await invite('one@example.test', 'MEMBER') // 25th, as pending
		await expect(invite('two@example.test', 'MEMBER')).rejects.toMatchObject(refused)
		await invite('obs@example.test', 'OBSERVER')
		// Re-inviting the same pending address is an update, not a new participant.
		await invite('one@example.test', 'MEMBER')
	})

	it('lets a pending invitee accept when the Operation is full of them', async () => {
		const { org, caller, operation } = await setup('TRIAL')
		await addMembers(operation.id, org.id, 23)
		const { ctx: inviteeCtx } = await signUpAndAuthenticate()
		const invitation = await caller.operationInvitation.create({
			operationId: operation.id,
			email: inviteeCtx.session?.user.email ?? '',
			role: 'MEMBER',
			organizationId: org.id,
		})
		await createCaller(inviteeCtx).operationInvitation.accept({ id: invitation.id })
	})

	it('refuses the 26th person through a join link, still lets observers in', async () => {
		const { org, caller, operation } = await setup('TRIAL')
		await addMembers(operation.id, org.id, 24) // 25 with the creator
		const link = await caller.operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})
		const { ctx: joinerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(joinerCtx).operationJoinLink.join({ id: link.id }),
		).rejects.toMatchObject(refused)

		const observerLink = await caller.operationJoinLink.create({
			operationId: operation.id,
			role: 'OBSERVER',
		})
		await createCaller(joinerCtx).operationJoinLink.join({ id: observerLink.id })
	})

	it('refuses addExisting beyond 25', async () => {
		const { org, caller, operation } = await setup('TRIAL')
		await addMembers(operation.id, org.id, 24)
		const { userId } = await signUpAndAuthenticate()
		// Target must belong to the caller's Organization.
		await addOrganizationMember(org.betterAuthOrganizationId, userId, 'MEMBER')
		await expect(
			caller.operationMember.addExisting({ operationId: operation.id, userId }),
		).rejects.toMatchObject(refused)
	})

	it('does not limit a FREE Organization', async () => {
		const { org, caller, operation } = await setup('FREE')
		await addMembers(operation.id, org.id, 30)
		await caller.operationInvitation.create({
			operationId: operation.id,
			email: 'free@example.test',
			role: 'MEMBER',
			organizationId: org.id,
		})
	})
})
