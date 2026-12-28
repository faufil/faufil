import { db, eq, operations, organizations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { setInstanceOrganizationTier } from '../instance-organization-tier'
import { sweepOperationsPastPlannedEnd } from '../operation-planned-end'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const HOUR_MS = 60 * 60 * 1000

async function trialOrganization() {
	const { userId, ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	await db.update(organizations).set({ tier: 'TRIAL' }).where(eq(organizations.id, org.id))
	return { userId, ctx, org, caller: createCaller(ctx) }
}

async function operationRow(id: string) {
	const [row] = await db.select().from(operations).where(eq(operations.id, id))
	return row
}

function createOp(caller: ReturnType<typeof createCaller>, organizationId: string) {
	return caller.operation.create({
		name: 'Essai',
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
}

// Essai : fin prévue à l'ouverture, clôture automatique. Une Opération à la
// fois : operation-trial-one-at-a-time.integration.test.ts.
describe('operation router — Essai', () => {
	it('sets plannedEndAt = activatedAt + 24 h at first opening for TRIAL, never for FREE', async () => {
		const { org, caller } = await trialOrganization()
		const op = await createOp(caller, org.id)
		expect(op.plannedEndAt).toBeNull()
		const active = await caller.operation.update({ id: op.id, status: 'ACTIVE' })
		expect(active.activatedAt).not.toBeNull()
		expect(active.plannedEndAt?.getTime()).toBe(
			(active.activatedAt as Date).getTime() + 24 * HOUR_MS,
		)

		const { ctx } = await signUpAndAuthenticate()
		const freeOrg = await createOrganizationAs(ctx)
		const freeCaller = createCaller(ctx)
		const freeOp = await createOp(freeCaller, freeOrg.id)
		const freeActive = await freeCaller.operation.update({ id: freeOp.id, status: 'ACTIVE' })
		expect(freeActive.plannedEndAt).toBeNull()
	})

	it('refuses to reopen a closed TRIAL Operation', async () => {
		const { org, caller } = await trialOrganization()
		const op = await createOp(caller, org.id)
		await caller.operation.update({ id: op.id, status: 'ACTIVE' })
		await caller.operation.update({ id: op.id, status: 'CLOSED' })
		await expect(caller.operation.update({ id: op.id, status: 'ACTIVE' })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	it('still reopens a closed FREE Operation', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const op = await createOp(caller, org.id)
		await caller.operation.update({ id: op.id, status: 'CLOSED' })
		const reopened = await caller.operation.update({ id: op.id, status: 'ACTIVE' })
		expect(reopened.status).toBe('ACTIVE')
	})
})

describe('sweepOperationsPastPlannedEnd', () => {
	it('closes an ACTIVE Operation past its planned end and touches no other', async () => {
		const { org, caller } = await trialOrganization()
		const due = await createOp(caller, org.id)
		await caller.operation.update({ id: due.id, status: 'ACTIVE' })

		const { ctx } = await signUpAndAuthenticate()
		const freeOrg = await createOrganizationAs(ctx)
		const freeCaller = createCaller(ctx)
		const notDue = await createOp(freeCaller, freeOrg.id)
		await freeCaller.operation.update({ id: notDue.id, status: 'ACTIVE' })
		const noEnd = await createOp(freeCaller, freeOrg.id)
		await freeCaller.operation.update({ id: noEnd.id, status: 'ACTIVE' })

		const now = new Date()
		await db
			.update(operations)
			.set({ plannedEndAt: new Date(now.getTime() - 1000) })
			.where(eq(operations.id, due.id))
		await db
			.update(operations)
			.set({ plannedEndAt: new Date(now.getTime() + HOUR_MS) })
			.where(eq(operations.id, notDue.id))

		const result = await sweepOperationsPastPlannedEnd(now)
		expect(result.closed).toBeGreaterThanOrEqual(1)

		const rows = await db.select().from(operations)
		const byId = new Map(rows.map((row) => [row.id, row]))
		expect(byId.get(due.id)?.status).toBe('CLOSED')
		expect(byId.get(due.id)?.closedAt).not.toBeNull()
		expect(byId.get(notDue.id)?.status).toBe('ACTIVE')
		expect(byId.get(noEnd.id)?.status).toBe('ACTIVE')

		// Idempotent: a second pass closes nothing more for it.
		await sweepOperationsPastPlannedEnd(now)
		expect(
			(await db.select().from(operations).where(eq(operations.id, due.id)))[0]?.closedAt,
		).toEqual(byId.get(due.id)?.closedAt)
	})
})

// Quitter l'essai lève la clôture à 24 heures.
describe('setInstanceOrganizationTier and the planned end', () => {
	it('keeps an open trial Operation open once the Organization leaves TRIAL', async () => {
		const { userId, org, caller } = await trialOrganization()
		const op = await createOp(caller, org.id)
		const active = await caller.operation.update({ id: op.id, status: 'ACTIVE' })
		expect(active.plannedEndAt).not.toBeNull()

		await setInstanceOrganizationTier({ organizationId: org.id, tier: 'FREE', actorUserId: userId })
		expect((await caller.operation.get({ id: op.id }))?.plannedEndAt).toBeNull()

		await sweepOperationsPastPlannedEnd(
			new Date((active.activatedAt as Date).getTime() + 25 * HOUR_MS),
		)
		const row = await operationRow(op.id)
		expect(row?.status).toBe('ACTIVE')
		expect(row?.plannedEndAt).toBeNull()
	})

	it('keeps a trial Operation reopened after leaving TRIAL open', async () => {
		const { userId, org, caller } = await trialOrganization()
		const op = await createOp(caller, org.id)
		const active = await caller.operation.update({ id: op.id, status: 'ACTIVE' })
		await caller.operation.update({ id: op.id, status: 'CLOSED' })

		await setInstanceOrganizationTier({ organizationId: org.id, tier: 'FREE', actorUserId: userId })
		const reopened = await caller.operation.update({ id: op.id, status: 'ACTIVE' })
		expect(reopened.plannedEndAt).toBeNull()

		await sweepOperationsPastPlannedEnd(
			new Date((active.activatedAt as Date).getTime() + 25 * HOUR_MS),
		)
		expect((await operationRow(op.id))?.status).toBe('ACTIVE')
	})

	it('changes nothing on the Operations from FREE to PAID', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const op = await createOp(caller, org.id)
		await caller.operation.update({ id: op.id, status: 'ACTIVE' })
		const plannedEndAt = new Date(Date.now() + HOUR_MS)
		await db.update(operations).set({ plannedEndAt }).where(eq(operations.id, op.id))
		const before = await operationRow(op.id)

		await setInstanceOrganizationTier({ organizationId: org.id, tier: 'PAID', actorUserId: userId })
		expect(await operationRow(op.id)).toEqual(before)
	})

	it('sets no planned end on an open Operation when going back to TRIAL', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const op = await createOp(caller, org.id)
		await caller.operation.update({ id: op.id, status: 'ACTIVE' })

		await setInstanceOrganizationTier({
			organizationId: org.id,
			tier: 'TRIAL',
			actorUserId: userId,
		})
		expect((await operationRow(op.id))?.plannedEndAt).toBeNull()
	})
})
