import {
	and,
	db,
	eq,
	instanceAuditLog,
	instanceManagers,
	organizationProvisioningInvites,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function grantInstanceManager() {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(instanceManagers).values({ userId })
	return { userId, ctx }
}

describe('organizationProvisioningInviteRouter', () => {
	it('FORBIDs list/create/revoke to a non-Instance-Manager', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)

		await expect(caller.organizationProvisioningInvite.list()).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		await expect(
			caller.organizationProvisioningInvite.create({
				email: `stranger-${crypto.randomUUID()}@example.test`,
				tier: 'FREE',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			caller.organizationProvisioningInvite.revoke({ id: crypto.randomUUID() }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('creates a pending invite with the default 14-day expiry, writes an audit event, and lists it', async () => {
		const { userId, ctx } = await grantInstanceManager()
		const caller = createCaller(ctx)
		const email = `tester-${crypto.randomUUID()}@example.test`

		const before = Date.now()
		const created = await caller.organizationProvisioningInvite.create({ email, tier: 'PAID' })
		const after = Date.now()

		expect(created.email).toBe(email)
		expect(created.tier).toBe('PAID')
		expect(created.status).toBe('pending')
		expect(created.usedAt).toBeNull()
		expect(created.revokedAt).toBeNull()
		expect(created.organizationId).toBeNull()
		expect(created.createdByEmail).not.toBeNull()
		expect(created.createdByName).not.toBeNull()
		expect(created.organizationName).toBeNull()

		const expectedMinExpiry = before + 14 * 24 * 60 * 60 * 1000
		const expectedMaxExpiry = after + 14 * 24 * 60 * 60 * 1000
		const expiresAtMs = new Date(created.expiresAt).getTime()
		expect(expiresAtMs).toBeGreaterThanOrEqual(expectedMinExpiry)
		expect(expiresAtMs).toBeLessThanOrEqual(expectedMaxExpiry)

		const list = await caller.organizationProvisioningInvite.list()
		expect(list.some((row) => row.id === created.id)).toBe(true)

		const [audit] = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.targetId, created.id))
		expect(audit?.action).toBe('organizationProvisioningInvite.created')
		expect(audit?.actorUserId).toBe(userId)
	})

	it('honors a custom expiresInDays', async () => {
		const { ctx } = await grantInstanceManager()
		const caller = createCaller(ctx)
		const email = `tester-${crypto.randomUUID()}@example.test`

		const created = await caller.organizationProvisioningInvite.create({
			email,
			tier: 'FREE',
			expiresInDays: 1,
		})

		const expiresAtMs = new Date(created.expiresAt).getTime()
		expect(expiresAtMs).toBeLessThan(Date.now() + 2 * 24 * 60 * 60 * 1000)
	})

	it('revokes a pending invite, flips its computed status, and writes an audit event', async () => {
		const { userId, ctx } = await grantInstanceManager()
		const caller = createCaller(ctx)
		const email = `tester-${crypto.randomUUID()}@example.test`
		const created = await caller.organizationProvisioningInvite.create({ email, tier: 'FREE' })

		const revoked = await caller.organizationProvisioningInvite.revoke({ id: created.id })

		expect(revoked.status).toBe('revoked')
		expect(revoked.revokedAt).not.toBeNull()

		// `create` above already wrote its own audit row against this same
		// targetId — filter on `action` as well as targetId to pick out the
		// revoke event specifically.
		const [audit] = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.targetId, created.id),
					eq(instanceAuditLog.action, 'organizationProvisioningInvite.revoked'),
				),
			)
		expect(audit).toBeDefined()
		expect(audit?.actorUserId).toBe(userId)
	})

	it('NOT_FOUNDs a revoke of an unknown id', async () => {
		const { ctx } = await grantInstanceManager()
		const caller = createCaller(ctx)

		await expect(
			caller.organizationProvisioningInvite.revoke({ id: crypto.randomUUID() }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('computes expired/used from the raw columns, not a stored status', async () => {
		const { ctx } = await grantInstanceManager()
		const caller = createCaller(ctx)

		const expiredEmail = `tester-${crypto.randomUUID()}@example.test`
		const expired = await caller.organizationProvisioningInvite.create({
			email: expiredEmail,
			tier: 'FREE',
		})
		await db
			.update(organizationProvisioningInvites)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(organizationProvisioningInvites.id, expired.id))

		const usedEmail = `tester-${crypto.randomUUID()}@example.test`
		const used = await caller.organizationProvisioningInvite.create({
			email: usedEmail,
			tier: 'FREE',
		})
		await db
			.update(organizationProvisioningInvites)
			.set({ usedAt: new Date() })
			.where(eq(organizationProvisioningInvites.id, used.id))

		const list = await caller.organizationProvisioningInvite.list()
		expect(list.find((row) => row.id === expired.id)?.status).toBe('expired')
		expect(list.find((row) => row.id === used.id)?.status).toBe('used')
	})
})
