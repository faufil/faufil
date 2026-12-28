import { and, db, eq, instanceAuditLog, organizations, pool, users } from '@faufil/db'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { orgInviteRateLimited } from './org-invite'
import { createCaller, createInvite, instanceManagerCtx, post } from './org-invite-test-helpers'

// A name whose initials are 8 random capitals: the derived tag is then unique to
// this test run, on a database other runs share.
function randomName(): { name: string; base: string } {
	const letters = Array.from({ length: 8 }, () =>
		String.fromCharCode(65 + Math.floor(Math.random() * 26)),
	)
	return { name: letters.map((l) => `${l}ab`).join(' '), base: letters.join('') }
}

function claimBody(organizationName: string, extra: Record<string, unknown> = {}) {
	return {
		organizationName,
		adminName: 'Ada',
		password: 'correct-horse-battery-staple',
		...extra,
	}
}

async function claimedTag(res: Response): Promise<string | undefined> {
	const { organizationId } = (await res.json()) as { organizationId: string }
	const [org] = await db.select().from(organizations).where(eq(organizations.id, organizationId))
	return org?.tag
}

describe('POST /api/org-invite/:id/accept without a tag', () => {
	beforeEach(() => orgInviteRateLimited.reset())

	it('derives the tag from the initials of the name', async () => {
		const { invite } = await createInvite()
		const { name, base } = randomName()
		const res = await post(invite.id, claimBody(name))
		expect(res.status).toBe(200)
		expect(await claimedTag(res)).toBe(base)
	})

	it('adds a number when the derived tag is taken', async () => {
		const { name, base } = randomName()
		const caller = createCaller(await instanceManagerCtx())
		await caller.organization.create({ name: 'Existing Org', tag: base })

		const { invite } = await createInvite()
		const res = await post(invite.id, claimBody(name))
		expect(res.status).toBe(200)
		expect(await claimedTag(res)).toBe(`${base}2`)
	})

	it('gives two simultaneous claims with the same name two different tags', async () => {
		const { name, base } = randomName()
		const [a, b] = await Promise.all([createInvite(), createInvite()])
		const responses = await Promise.all([
			post(a.invite.id, claimBody(name)),
			post(b.invite.id, claimBody(name)),
		])
		expect(responses.map((r) => r.status)).toEqual([200, 200])
		const tags = await Promise.all(responses.map(claimedTag))
		expect(tags.sort()).toEqual([base, `${base}2`])
	})

	it('falls back to ORG for a name without a Latin letter', async () => {
		const { invite } = await createInvite()
		const res = await post(invite.id, claimBody('Красный Крест'))
		expect(res.status).toBe(200)
		expect(await claimedTag(res)).toMatch(/^ORG\d*$/)
	})

	it('keeps the tag an older client still sends', async () => {
		const { invite } = await createInvite()
		const tag = `OLD-${crypto.randomUUID()}`
		const res = await post(invite.id, claimBody('Old Client Org', { tag }))
		expect(res.status).toBe(200)
		expect(await claimedTag(res)).toBe(tag)
	})
})

describe('POST /api/org-invite/:id/accept, consent for a trial', () => {
	beforeEach(() => orgInviteRateLimited.reset())

	it('refuses a TRIAL invite without consent, creating no account', async () => {
		const { invite, email } = await createInvite({ tier: 'TRIAL' })
		const res = await post(invite.id, claimBody(randomName().name))
		expect(res.status).toBe(400)
		expect(await res.json()).toEqual({ error: 'CONSENT_REQUIRED' })
		const [u] = await db.select().from(users).where(eq(users.email, email))
		expect(u).toBeUndefined()

		const refused = await post(invite.id, claimBody(randomName().name, { trialConsent: false }))
		expect(refused.status).toBe(400)
	})

	it('records the consent of a TRIAL claim in the consumption audit entry', async () => {
		const { invite } = await createInvite({ tier: 'TRIAL' })
		const res = await post(invite.id, claimBody(randomName().name, { trialConsent: true }))
		expect(res.status).toBe(200)
		const [audit] = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.targetId, invite.id),
					eq(instanceAuditLog.action, 'organizationProvisioningInvite.consumed'),
				),
			)
		expect(audit?.metadata).toMatchObject({ trialConsent: true })
	})

	it('accepts a FREE invite without consent', async () => {
		const { invite } = await createInvite({ tier: 'FREE' })
		const res = await post(invite.id, claimBody(randomName().name))
		expect(res.status).toBe(200)
	})
})

afterAll(async () => {
	await pool.end()
})
