import { db, eq, organizations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// An invitation received by email and the Operations someone belongs to say,
// like `operationJoinLink.get`, whether the Operation is a 24-hour trial.
async function setUp(tier: 'TRIAL' | 'FREE') {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const logoUrl = 'https://cdn.example/trial-logo.png'
	await db.update(organizations).set({ tier, logoUrl }).where(eq(organizations.id, org.id))
	const operation = await createCaller(adminCtx).operation.create({
		name: 'Trial lists Op',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	const { ctx: inviteeCtx } = await signUpAndAuthenticate()
	const email = inviteeCtx.session?.user.email
	if (!email) throw new Error('invitee has no email')
	return { adminCtx, inviteeCtx, org, logoUrl, operation, email }
}

describe('operationInvitation.listMine, trial and inviter', () => {
	it('gives the inviting Organization and the trial flag', async () => {
		const { adminCtx, inviteeCtx, org, logoUrl, operation, email } = await setUp('TRIAL')
		await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email,
			role: 'ACTEUR',
			organizationId: org.id,
		})
		const [invitation] = await createCaller(inviteeCtx).operationInvitation.listMine()
		expect(invitation).toMatchObject({
			operationId: operation.id,
			organizationName: org.name,
			organizationLogoUrl: logoUrl,
			trial: true,
		})
	})

	it('falls back on the owning Organization and is no trial on another tier', async () => {
		const { adminCtx, inviteeCtx, org, operation, email } = await setUp('FREE')
		await createCaller(adminCtx).operationInvitation.create({
			operationId: operation.id,
			email,
			role: 'OBSERVER',
		})
		const [invitation] = await createCaller(inviteeCtx).operationInvitation.listMine()
		expect(invitation).toMatchObject({ organizationName: org.name, trial: false })
	})
})

describe('operationMember.listMine, trial', () => {
	it.each([
		['TRIAL', true],
		['FREE', false],
	] as const)('an Organization on %s gives trial %s', async (tier, trial) => {
		const { adminCtx, operation } = await setUp(tier)
		const memberships = await createCaller(adminCtx).operationMember.listMine()
		expect(memberships.find((item) => item.operation.id === operation.id)?.trial).toBe(trial)
	})
})
