import { db, instanceManagers, pool } from '@faufil/db'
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

function sentMessage() {
	return (sendEmail.mock.calls[0] as unknown as [{ subject: string; html: string }])[0]
}

describe('provisioning invite: language of the email', () => {
	it('sends the email in English with the language on the link when locale is en', async () => {
		const caller = await managerCaller()
		const email = `en-${crypto.randomUUID()}@example.test`

		const created = await caller.organizationProvisioningInvite.create({
			email,
			tier: 'TRIAL',
			sendEmail: true,
			locale: 'en',
		})

		const message = sentMessage()
		expect(message.subject).toBe('Your Faufil trial')
		expect(message.html).toContain(`/org-invite/${created.id}?lang=en`)
		expect(message.html).toMatch(/expires on /)
	})

	it('sends the email in French when locale is absent', async () => {
		const caller = await managerCaller()
		const email = `fr-${crypto.randomUUID()}@example.test`

		const created = await caller.organizationProvisioningInvite.create({
			email,
			tier: 'FREE',
			sendEmail: true,
		})

		const message = sentMessage()
		expect(message.subject).toBe('Créez votre Organisation sur Faufil')
		expect(message.html).toContain(`/org-invite/${created.id}?lang=fr`)
	})

	it('refuses an unknown locale', async () => {
		const caller = await managerCaller()
		await expect(
			caller.organizationProvisioningInvite.create({
				email: `de-${crypto.randomUUID()}@example.test`,
				tier: 'TRIAL',
				// @ts-expect-error: only fr and en ship
				locale: 'de',
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		expect(sendEmail).not.toHaveBeenCalled()
	})
})
