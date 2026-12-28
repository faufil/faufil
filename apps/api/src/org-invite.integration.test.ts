import {
	and,
	db,
	eq,
	instanceAuditLog,
	organizationProvisioningInvites,
	organizations,
	pool,
	users,
} from '@faufil/db'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import {
	createCaller,
	createInvite,
	get,
	instanceManagerCtx,
	post,
} from './org-invite-test-helpers'

import { orgInviteRateLimited } from './org-invite'

describe('GET /api/org-invite/:id', () => {
	it('404-equivalent 403s an unknown id', async () => {
		const res = await get(crypto.randomUUID())
		expect(res.status).toBe(403)
		expect(await res.json()).toEqual({ error: 'INVALID_INVITE' })
	})

	it('returns email + tier for a pending invite', async () => {
		const { invite, email } = await createInvite({ tier: 'PAID' })
		const res = await get(invite.id)
		expect(res.status).toBe(200)
		expect(await res.json()).toEqual({ email, tier: 'PAID' })
	})

	it('403s a revoked invite exactly like an unknown one (undistinguished)', async () => {
		const { invite } = await createInvite()
		const caller = createCaller(await instanceManagerCtx())
		await caller.organizationProvisioningInvite.revoke({ id: invite.id })

		const res = await get(invite.id)
		expect(res.status).toBe(403)
		expect(await res.json()).toEqual({ error: 'INVALID_INVITE' })
	})

	it('403s an expired invite the same way', async () => {
		const { invite } = await createInvite()
		await db
			.update(organizationProvisioningInvites)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(organizationProvisioningInvites.id, invite.id))

		const res = await get(invite.id)
		expect(res.status).toBe(403)
	})
})

describe('POST /api/org-invite/:id/accept', () => {
	beforeEach(() => orgInviteRateLimited.reset())

	it('403s an invalid invite id, creating no account', async () => {
		const res = await post(crypto.randomUUID(), {
			organizationName: 'Acme',
			tag: `ACME-${crypto.randomUUID()}`,
			adminName: 'Ada',
			password: 'correct-horse-battery-staple',
		})
		expect(res.status).toBe(403)
	})

	it('400s a malformed body', async () => {
		const { invite } = await createInvite()
		const res = await post(invite.id, {
			organizationName: '',
			tag: '',
			adminName: '',
			password: '',
		})
		expect(res.status).toBe(400)
	})

	it('403s an expired invite, creating no account', async () => {
		const { invite, email } = await createInvite()
		await db
			.update(organizationProvisioningInvites)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(organizationProvisioningInvites.id, invite.id))

		const res = await post(invite.id, {
			organizationName: 'Acme',
			tag: `ACME-${crypto.randomUUID()}`,
			adminName: 'Ada',
			password: 'correct-horse-battery-staple',
		})

		expect(res.status).toBe(403)
		const [u] = await db.select().from(users).where(eq(users.email, email))
		expect(u).toBeUndefined()
	})

	it('403s an accept revoked between the GET and the POST', async () => {
		const { invite } = await createInvite()

		// The claim screen opened while the invite was still pending…
		const getRes = await get(invite.id)
		expect(getRes.status).toBe(200)

		// …then an operator revokes it before the tester submits the form.
		const revokeCaller = createCaller(await instanceManagerCtx())
		await revokeCaller.organizationProvisioningInvite.revoke({ id: invite.id })

		const res = await post(invite.id, {
			organizationName: 'Acme',
			tag: `ACME-${crypto.randomUUID()}`,
			adminName: 'Ada',
			password: 'correct-horse-battery-staple',
		})
		expect(res.status).toBe(403)
	})

	it('409s a taken tag without creating an account, leaving the invite pending', async () => {
		const existingOrgCaller = createCaller(await instanceManagerCtx())
		const takenTag = `TAKEN-${crypto.randomUUID()}`
		await existingOrgCaller.organization.create({ name: 'Existing Org', tag: takenTag })

		const { invite, email } = await createInvite()
		const res = await post(invite.id, {
			organizationName: 'New Org',
			tag: takenTag,
			adminName: 'Ada',
			password: 'correct-horse-battery-staple',
		})

		expect(res.status).toBe(409)
		expect(await res.json()).toEqual({ error: 'TAG_TAKEN' })
		const [u] = await db.select().from(users).where(eq(users.email, email))
		expect(u).toBeUndefined()
		const [row] = await db
			.select()
			.from(organizationProvisioningInvites)
			.where(eq(organizationProvisioningInvites.id, invite.id))
		expect(row?.usedAt).toBeNull()
	})

	it('creates the Organization with the TRIAL Tier when consuming a TRIAL invite', async () => {
		const { invite } = await createInvite({ tier: 'TRIAL' })
		const res = await post(invite.id, {
			organizationName: 'Trial Org',
			tag: `TRIAL-${crypto.randomUUID()}`,
			adminName: 'Ada Field',
			password: 'correct-horse-battery-staple',
			trialConsent: true,
		})
		expect(res.status).toBe(200)
		const { organizationId } = (await res.json()) as { organizationId: string }
		const [org] = await db.select().from(organizations).where(eq(organizations.id, organizationId))
		expect(org?.tier).toBe('TRIAL')
	})

	it('creates the account + Organization, stamps the invite used, and audits consumption', async () => {
		const { invite, email } = await createInvite({ tier: 'PAID' })
		const tag = `NEWORG-${crypto.randomUUID()}`

		const res = await post(invite.id, {
			organizationName: 'New Tester Org',
			tag,
			adminName: 'Ada Field',
			// A client-sent `tier` must be silently ignored — the invite's own PAID
			// tier is the only source: a client never picks its own tier,
			// so never FREE from here.
			tier: 'FREE',
			password: 'correct-horse-battery-staple',
		})

		expect(res.status).toBe(200)
		const { organizationId } = (await res.json()) as { organizationId: string }

		const [org] = await db.select().from(organizations).where(eq(organizations.id, organizationId))
		expect(org?.name).toBe('New Tester Org')
		expect(org?.tag).toBe(tag)
		expect(org?.tier).toBe('PAID')

		const [u] = await db.select().from(users).where(eq(users.email, email))
		expect(u?.name).toBe('Ada Field')
		expect(u?.emailVerified).toBe(true)

		const [updatedInvite] = await db
			.select()
			.from(organizationProvisioningInvites)
			.where(eq(organizationProvisioningInvites.id, invite.id))
		expect(updatedInvite?.usedAt).not.toBeNull()
		expect(updatedInvite?.organizationId).toBe(organizationId)

		// createInvite() above already wrote its own 'created' audit row against
		// this same targetId — filter on `action` too, to pick out consumption.
		const [audit] = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.targetId, invite.id),
					eq(instanceAuditLog.action, 'organizationProvisioningInvite.consumed'),
				),
			)
		expect(audit).toBeDefined()
		expect(audit?.actorUserId).toBe(u?.id)
	})

	it('403s a second accept attempt on an already-used invite', async () => {
		const { invite } = await createInvite()
		const firstTag = `FIRST-${crypto.randomUUID()}`
		const first = await post(invite.id, {
			organizationName: 'First Org',
			tag: firstTag,
			adminName: 'Ada',
			password: 'correct-horse-battery-staple',
		})
		expect(first.status).toBe(200)

		const second = await post(invite.id, {
			organizationName: 'Second Org',
			tag: `SECOND-${crypto.randomUUID()}`,
			adminName: 'Ada',
			password: 'correct-horse-battery-staple',
		})
		expect(second.status).toBe(403)
	})
})

afterAll(async () => {
	await pool.end()
})
