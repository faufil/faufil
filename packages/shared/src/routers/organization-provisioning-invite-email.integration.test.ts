import { db, eq, instanceManagers, organizationProvisioningInvites, pool } from '@faufil/db'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createCaller, signUpAndAuthenticate } from '../testing/router-harness'

// The SMTP send is the one thing replaced here: the rest of @faufil/db stays real.
const sendEmail = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@faufil/db', async (importOriginal) => ({
	...(await importOriginal<typeof import('@faufil/db')>()),
	sendEmail,
}))

afterAll(async () => {
	await pool.end()
})

beforeEach(() => {
	sendEmail.mockClear()
})

async function managerCaller() {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(instanceManagers).values({ userId })
	return createCaller(ctx)
}

describe('provisioning invite: TRIAL Tier and email delivery', () => {
	it('issues a TRIAL invite and stores the Tier', async () => {
		const caller = await managerCaller()
		const email = `trial-${crypto.randomUUID()}@example.test`

		const created = await caller.organizationProvisioningInvite.create({ email, tier: 'TRIAL' })

		expect(created.tier).toBe('TRIAL')
		const [row] = await db
			.select()
			.from(organizationProvisioningInvites)
			.where(eq(organizationProvisioningInvites.id, created.id))
		expect(row?.tier).toBe('TRIAL')
	})

	it('sends nothing unless sendEmail is true', async () => {
		const caller = await managerCaller()
		const email = `quiet-${crypto.randomUUID()}@example.test`

		await caller.organizationProvisioningInvite.create({ email, tier: 'TRIAL' })
		await caller.organizationProvisioningInvite.create({
			email,
			tier: 'TRIAL',
			sendEmail: false,
		})

		expect(sendEmail).not.toHaveBeenCalled()
	})

	it('emails the claim link to the invite address when sendEmail is true', async () => {
		const caller = await managerCaller()
		const email = `Loud-${crypto.randomUUID()}@Example.test`

		const created = await caller.organizationProvisioningInvite.create({
			email,
			tier: 'TRIAL',
			sendEmail: true,
		})

		expect(sendEmail).toHaveBeenCalledOnce()
		const [message] = sendEmail.mock.calls[0] as unknown as [
			{ to: string; subject: string; html: string },
		]
		expect(message.to).toBe(email.toLowerCase())
		expect(message.html).toContain(`/org-invite/${created.id}`)
		expect(message.html).toMatch(/expire le /)
	})
})
