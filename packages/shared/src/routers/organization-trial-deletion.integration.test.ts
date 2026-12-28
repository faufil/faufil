import { db, eq, instanceManagers, operations, organizations, pool } from '@faufil/db'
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

const DAY_MS = 24 * 60 * 60 * 1000

async function organizationWithClosedOperation(tier: 'TRIAL' | 'FREE', closedDaysAgo: number) {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const caller = createCaller(ctx)
	const op = await caller.operation.create({
		name: 'Essai',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	await caller.operation.update({ id: op.id, status: 'CLOSED' })
	await db.update(organizations).set({ tier }).where(eq(organizations.id, org.id))
	await db
		.update(operations)
		.set({ closedAt: new Date(Date.now() - closedDaysAgo * DAY_MS) })
		.where(eq(operations.id, op.id))
	return { org, caller }
}

async function newInstanceManager() {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(instanceManagers).values({ userId })
	return createCaller(ctx)
}

describe('organization.get trialDeletionAt', () => {
	it('gives the members the same date as the Administration d’instance', async () => {
		const { org, caller } = await organizationWithClosedOperation('TRIAL', 10)
		const member = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, member.userId, 'MEMBER')
		const managerCaller = await newInstanceManager()

		const detail = await managerCaller.instanceAdmin.getOrganization({ organizationId: org.id })
		expect(detail?.trialDeletionAt).toBeInstanceOf(Date)
		const asAdmin = await caller.organization.get({ id: org.id })
		const asMember = await createCaller(member.ctx).organization.get({ id: org.id })
		expect(asAdmin?.trialDeletionAt).toEqual(detail?.trialDeletionAt)
		expect(asMember?.trialDeletionAt).toEqual(detail?.trialDeletionAt)
	})

	it('is null outside the trial, and while an Operation is not closed', async () => {
		const free = await organizationWithClosedOperation('FREE', 10)
		expect((await free.caller.organization.get({ id: free.org.id }))?.trialDeletionAt).toBeNull()

		const trial = await organizationWithClosedOperation('TRIAL', 10)
		await trial.caller.operation.create({
			name: 'Suivante',
			owningOrganizationId: trial.org.id,
			type: 'REAL',
		})
		expect((await trial.caller.organization.get({ id: trial.org.id }))?.trialDeletionAt).toBeNull()
	})
})
