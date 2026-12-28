import { and, assignments, db, eq, operationMembers, organizations, pool, users } from '@faufil/db'
import { TRIAL_PARTICIPANT_LIMIT_MESSAGE, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

async function setup(tier?: 'TRIAL') {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	if (tier) await db.update(organizations).set({ tier }).where(eq(organizations.id, org.id))
	const caller = createCaller(ctx)
	const operation = await caller.operation.create({
		name: 'Entrée',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	return { ctx, userId, org, caller, operation }
}

async function membership(operationId: string, userId: string) {
	const [row] = await db
		.select()
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	return row
}

const emailOf = (ctx: Context) => ctx.session?.user.email ?? ''

// Adds `n` counted members straight in the DB (cheaper than n sign-ups).
async function addMembers(operationId: string, organizationId: string, n: number) {
	for (let i = 0; i < n; i++) {
		const id = generateId()
		await db
			.insert(users)
			.values({ id, name: id, email: `${id}@example.test`, emailVerified: false })
		await db
			.insert(operationMembers)
			.values({ id: generateId(), operationId, userId: id, organizationId, role: 'MEMBER' })
	}
}

async function assignmentsOf(operationId: string, userId: string) {
	return db
		.select({ id: assignments.id })
		.from(assignments)
		.where(and(eq(assignments.operationId, operationId), eq(assignments.userId, userId)))
}

// Entering an Operation never changes the role or Organization of
// someone already in it, and closes their pending invitations to it.
describe('entering an Operation', () => {
	it('an Admin who opens a Membre link stays Admin', async () => {
		const { ctx, userId, org, caller, operation } = await setup()
		const link = await caller.operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})
		await createCaller(ctx).operationJoinLink.join({ id: link.id })
		expect(await membership(operation.id, userId)).toMatchObject({
			role: 'ADMIN',
			organizationId: org.id,
		})
	})

	it('an Éditeur who accepts an Observateur invitation stays Éditeur, and the invitation is no longer pending', async () => {
		const { org, caller, operation } = await setup()
		const { ctx: editorCtx, userId: editorId } = await signUpAndAuthenticate()
		const invitation = await caller.operationInvitation.create({
			operationId: operation.id,
			email: emailOf(editorCtx),
			role: 'OBSERVER',
		})
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: operation.id,
			userId: editorId,
			organizationId: org.id,
			role: 'EDITOR',
		})
		await createCaller(editorCtx).operationInvitation.accept({ id: invitation.id })

		expect(await membership(operation.id, editorId)).toMatchObject({
			role: 'EDITOR',
			organizationId: org.id,
		})
		const pending = await caller.operationInvitation.list({ operationId: operation.id })
		expect(pending.map((i) => i.id)).not.toContain(invitation.id)
	})

	it('addExisting closes the pending invitation to this Operation, not to another one', async () => {
		const { org, caller, operation } = await setup()
		const other = await caller.operation.create({
			name: 'Autre',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const { ctx: targetCtx, userId: targetId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, targetId, 'MEMBER')
		const invite = (operationId: string) =>
			caller.operationInvitation.create({
				operationId,
				email: emailOf(targetCtx),
				role: 'MEMBER',
				organizationId: org.id,
			})
		const here = await invite(operation.id)
		const there = await invite(other.id)

		await caller.operationMember.addExisting({ operationId: operation.id, userId: targetId })

		const pendingHere = await caller.operationInvitation.list({ operationId: operation.id })
		expect(pendingHere.map((i) => i.id)).not.toContain(here.id)
		const pendingThere = await caller.operationInvitation.list({ operationId: other.id })
		expect(pendingThere.map((i) => i.id)).toContain(there.id)
	})

	it('selfPromote closes the pending invitation to this Operation', async () => {
		const { org, caller, operation } = await setup()
		const { ctx: editorCtx, userId: editorId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, editorId, 'EDITOR')
		const invitation = await caller.operationInvitation.create({
			operationId: operation.id,
			email: emailOf(editorCtx),
			role: 'MEMBER',
			organizationId: org.id,
		})
		await createCaller(editorCtx).operationMember.selfPromote({
			operationId: operation.id,
			organizationId: org.id,
			role: 'EDITOR',
		})
		const pending = await caller.operationInvitation.list({ operationId: operation.id })
		expect(pending.map((i) => i.id)).not.toContain(invitation.id)
	})

	it('in a trial, a person invited then added counts once in the 25', async () => {
		const { org, caller, operation } = await setup('TRIAL')
		await addMembers(operation.id, org.id, 22) // + creator = 23
		const { ctx: targetCtx, userId: targetId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, targetId, 'MEMBER')
		const invite = (email: string) =>
			caller.operationInvitation.create({
				operationId: operation.id,
				email,
				role: 'MEMBER',
				organizationId: org.id,
			})
		await invite(emailOf(targetCtx)) // 24, as pending
		await caller.operationMember.addExisting({ operationId: operation.id, userId: targetId })

		await invite('twenty-fifth@example.test')
		await expect(invite('twenty-sixth@example.test')).rejects.toMatchObject({
			code: 'FORBIDDEN',
			message: TRIAL_PARTICIPANT_LIMIT_MESSAGE,
		})
	})

	it('an Observateur link with an Organization creates no Moyen', async () => {
		const { org, caller, operation } = await setup()
		const link = await caller.operationJoinLink.create({
			operationId: operation.id,
			role: 'OBSERVER',
			organizationId: org.id,
		})
		const { ctx: joinerCtx, userId: joinerId } = await signUpAndAuthenticate()
		await createCaller(joinerCtx).operationJoinLink.join({ id: link.id })

		expect(await membership(operation.id, joinerId)).toMatchObject({ role: 'OBSERVER' })
		expect(await assignmentsOf(operation.id, joinerId)).toHaveLength(0)
	})

	it('in a full trial, the last invited person can still be added', async () => {
		const { org, caller, operation } = await setup('TRIAL')
		await addMembers(operation.id, org.id, 23) // + creator = 24
		const { ctx: targetCtx, userId: targetId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, targetId, 'MEMBER')
		await caller.operationInvitation.create({
			operationId: operation.id,
			email: emailOf(targetCtx),
			role: 'MEMBER',
			organizationId: org.id,
		}) // 25, as pending
		await caller.operationMember.addExisting({ operationId: operation.id, userId: targetId })
	})

	it('an Observateur who opens a Membre link in a full trial stays Observateur, with no Moyen', async () => {
		const { org, caller, operation } = await setup('TRIAL')
		await addMembers(operation.id, org.id, 24) // + creator = 25
		const { ctx: observerCtx, userId: observerId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: generateId(),
			operationId: operation.id,
			userId: observerId,
			organizationId: null,
			role: 'OBSERVER',
		})
		const link = await caller.operationJoinLink.create({
			operationId: operation.id,
			role: 'MEMBER',
			organizationId: org.id,
		})
		await createCaller(observerCtx).operationJoinLink.join({ id: link.id })

		expect(await membership(operation.id, observerId)).toMatchObject({ role: 'OBSERVER' })
		expect(await assignmentsOf(operation.id, observerId)).toHaveLength(0)
	})
})
