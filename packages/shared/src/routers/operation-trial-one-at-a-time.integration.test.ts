import { db, eq, instanceManagers, operations, organizations, pool } from '@faufil/db'
import { TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { sweepOperationsPastPlannedEnd } from '../operation-planned-end'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const DAY_MS = 24 * 60 * 60 * 1000

async function organizationWithTier(tier: 'TRIAL' | 'FREE' | 'PAID') {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	await db.update(organizations).set({ tier }).where(eq(organizations.id, org.id))
	return { org, caller: createCaller(ctx) }
}

function createOp(caller: ReturnType<typeof createCaller>, organizationId: string, name = 'Essai') {
	return caller.operation.create({ name, owningOrganizationId: organizationId, type: 'REAL' })
}

const refused = { code: 'FORBIDDEN', message: TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE }

// À l'essai, une Opération à la fois, sans limite de nombre.
describe('operation.create — Essai, une Opération à la fois', () => {
	it('refuses a second Operation while the first is in preparation', async () => {
		const { org, caller } = await organizationWithTier('TRIAL')
		await createOp(caller, org.id)
		await expect(createOp(caller, org.id)).rejects.toMatchObject(refused)
	})

	it('refuses a second Operation while the first is open', async () => {
		const { org, caller } = await organizationWithTier('TRIAL')
		const first = await createOp(caller, org.id)
		await caller.operation.update({ id: first.id, status: 'ACTIVE' })
		await expect(createOp(caller, org.id)).rejects.toMatchObject(refused)
	})

	it('accepts one after a manual closure, then a third after the second closes', async () => {
		const { org, caller } = await organizationWithTier('TRIAL')
		const first = await createOp(caller, org.id)
		await caller.operation.update({ id: first.id, status: 'ACTIVE' })
		await caller.operation.update({ id: first.id, status: 'CLOSED' })
		const second = await createOp(caller, org.id)
		await expect(createOp(caller, org.id)).rejects.toMatchObject(refused)
		await caller.operation.update({ id: second.id, status: 'CLOSED' })
		await expect(createOp(caller, org.id)).resolves.toMatchObject({ status: 'PREPARING' })
	})

	it('accepts one after the automatic closure at the planned end', async () => {
		const { org, caller } = await organizationWithTier('TRIAL')
		const first = await createOp(caller, org.id)
		await caller.operation.update({ id: first.id, status: 'ACTIVE' })
		const now = new Date()
		await db
			.update(operations)
			.set({ plannedEndAt: new Date(now.getTime() - 1000) })
			.where(eq(operations.id, first.id))
		await sweepOperationsPastPlannedEnd(now)
		await expect(createOp(caller, org.id)).resolves.toMatchObject({ status: 'PREPARING' })
	})

	it('accepts one after the first is deleted', async () => {
		const { org, caller } = await organizationWithTier('TRIAL')
		const first = await createOp(caller, org.id)
		await caller.operation.delete({ id: first.id })
		await expect(createOp(caller, org.id)).resolves.toMatchObject({ status: 'PREPARING' })
	})

	it('lets only one of two simultaneous creations through', async () => {
		const { org, caller } = await organizationWithTier('TRIAL')
		const results = await Promise.allSettled([
			createOp(caller, org.id, 'Une'),
			createOp(caller, org.id, 'Deux'),
		])
		expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
		const [rejection] = results.filter((result) => result.status === 'rejected')
		expect((rejection as PromiseRejectedResult).reason).toMatchObject(refused)
		const rows = await db
			.select({ id: operations.id })
			.from(operations)
			.where(eq(operations.owningOrganizationId, org.id))
		expect(rows).toHaveLength(1)
	})

	it.each(['FREE', 'PAID'] as const)(
		'lets a %s Organization open several at once',
		async (tier) => {
			const { org, caller } = await organizationWithTier(tier)
			const first = await createOp(caller, org.id)
			await caller.operation.update({ id: first.id, status: 'ACTIVE' })
			await createOp(caller, org.id)
			await createOp(caller, org.id)
		},
	)
})

// La suppression de l'Organisation d'essai part de la dernière clôture.
describe('trial deletion date with several Operations', () => {
	it('has none while an Operation is not closed, then counts from the last closure', async () => {
		const { org, caller } = await organizationWithTier('TRIAL')
		const { ctx: managerCtx } = await signUpAndAuthenticate()
		if (!managerCtx.session) throw new Error('expected an authenticated context')
		await db.insert(instanceManagers).values({ userId: managerCtx.session.user.id })
		const manager = createCaller(managerCtx)
		const deletionAt = async () =>
			(await manager.instanceAdmin.getOrganization({ organizationId: org.id }))?.trialDeletionAt

		const first = await createOp(caller, org.id)
		await caller.operation.update({ id: first.id, status: 'CLOSED' })
		await db
			.update(operations)
			.set({ closedAt: new Date(Date.now() - 30 * DAY_MS) })
			.where(eq(operations.id, first.id))
		const second = await createOp(caller, org.id)
		expect(await deletionAt()).toBeNull()

		await caller.operation.update({ id: second.id, status: 'CLOSED' })
		await db
			.update(operations)
			.set({ closedAt: new Date(Date.now() - 10 * DAY_MS) })
			.where(eq(operations.id, second.id))
		const days = (((await deletionAt())?.getTime() ?? 0) - Date.now()) / DAY_MS
		expect(Math.round(days)).toBe(170)
	})
})
