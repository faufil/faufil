import {
	and,
	db,
	eq,
	instanceAuditLog,
	instanceManagers,
	operations,
	organizations,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { sweepExpiredTrialOrganizations } from '../trial-organization-retention'

afterAll(async () => {
	await pool.end()
})

const DAY_MS = 24 * 60 * 60 * 1000

async function organizationWithClosedOperation(
	tier: 'TRIAL' | 'FREE' | 'PAID',
	closedDaysAgo: number,
) {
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
	return { ctx, org, caller }
}

async function newInstanceManager() {
	const { ctx } = await signUpAndAuthenticate()
	if (!ctx.session) throw new Error('expected an authenticated context')
	const userId = ctx.session.user.id
	await db.insert(instanceManagers).values({ userId })
	return { userId, caller: createCaller(ctx) }
}

async function orgExists(id: string) {
	const rows = await db
		.select({ id: organizations.id })
		.from(organizations)
		.where(eq(organizations.id, id))
	return rows.length === 1
}

describe('sweepExpiredTrialOrganizations', () => {
	it('deletes a TRIAL Organization closed over 180 days ago and writes the Registre', async () => {
		const { org } = await organizationWithClosedOperation('TRIAL', 181)
		const result = await sweepExpiredTrialOrganizations()
		expect(result.deleted).toBeGreaterThanOrEqual(1)
		expect(await orgExists(org.id)).toBe(false)
		const [entry] = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.action, 'organization.trialDeleted'),
					eq(instanceAuditLog.targetId, org.id),
				),
			)
		expect(entry).toBeDefined()
	})

	it('keeps a TRIAL closed under 180 days ago, and FREE/PAID however old', async () => {
		const recent = await organizationWithClosedOperation('TRIAL', 179)
		const free = await organizationWithClosedOperation('FREE', 400)
		const paid = await organizationWithClosedOperation('PAID', 400)
		await sweepExpiredTrialOrganizations()
		expect(await orgExists(recent.org.id)).toBe(true)
		expect(await orgExists(free.org.id)).toBe(true)
		expect(await orgExists(paid.org.id)).toBe(true)
	})

	it('keeps a TRIAL Organization that has no closed Operation yet', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, org.id))
		await sweepExpiredTrialOrganizations()
		expect(await orgExists(org.id)).toBe(true)
	})
})

describe('instanceAdmin.setOrganizationTier', () => {
	it('lets an Instance Manager change the Tier, audited; a non-manager is refused', async () => {
		const { org, caller } = await organizationWithClosedOperation('TRIAL', 181)
		const { userId, caller: managerCaller } = await newInstanceManager()

		await expect(
			caller.instanceAdmin.setOrganizationTier({ organizationId: org.id, tier: 'FREE' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await managerCaller.instanceAdmin.setOrganizationTier({ organizationId: org.id, tier: 'FREE' })
		const [row] = await db.select().from(organizations).where(eq(organizations.id, org.id))
		expect(row?.tier).toBe('FREE')
		const [entry] = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.action, 'organization.tierChanged'),
					eq(instanceAuditLog.targetId, org.id),
				),
			)
		expect(entry?.actorUserId).toBe(userId)

		// Out of the sweep, and free to create another Operation.
		await sweepExpiredTrialOrganizations()
		expect(await orgExists(org.id)).toBe(true)
		await caller.operation.create({ name: 'Autre', owningOrganizationId: org.id, type: 'REAL' })

		const detail = await managerCaller.instanceAdmin.getOrganization({ organizationId: org.id })
		expect(detail?.trialDeletionAt).toBeNull()
	})

	it('shows the planned deletion date for a closed TRIAL Organization', async () => {
		const { org } = await organizationWithClosedOperation('TRIAL', 10)
		const { caller } = await newInstanceManager()
		const detail = await caller.instanceAdmin.getOrganization({
			organizationId: org.id,
		})
		const days = ((detail?.trialDeletionAt?.getTime() ?? 0) - Date.now()) / DAY_MS
		expect(Math.round(days)).toBe(170)
	})
})
