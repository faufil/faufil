// A genuine "forgot password" request and provision-org's brand-new-account
// activation link both go through the exact same Better Auth call
// (`auth.api.requestPasswordReset` → `sendResetPassword`), so `sendResetPassword` has no
// way on its own to tell a stranger who forgot a password they've had for years apart
// from a customer who has never had one. `markPasswordResetAsActivation` is the seam
// provision-org uses to say which case this is, for one email, right before firing the
// request — see its neighbour `observeResetPasswordUrl` in ./auth.ts for why this is a
// process-global synchronous seam rather than a request parameter (Better Auth's own
// `request-password-reset` endpoint takes no metadata for this call). `./email` is
// mocked the same way the other auth.*.test.ts files do, so the emailed subject/html can
// be read back deterministically instead of scraping Maildev.

import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }))

import { auth, markPasswordResetAsActivation } from './auth'
import { pool } from './db'
import { sendEmail } from './email'

async function signUp(email: string) {
	await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Activation Email Test User' },
	})
}

async function requestReset(email: string) {
	vi.mocked(sendEmail).mockClear()
	await auth.api.requestPasswordReset({ body: { email, redirectTo: 'http://localhost:5173' } })
	expect(sendEmail).toHaveBeenCalledTimes(1)
	return vi.mocked(sendEmail).mock.calls[0]?.[0]
}

afterEach(() => {
	// A test that forgot to trigger the send (and so never cleared it itself) must not
	// leak the declared activation into the next test's request.
	markPasswordResetAsActivation(null)
})

describe('sendResetPassword — activation vs forgot-password', () => {
	it('sends an activation email (no "réinitialisation" wording, org named) when provisioning declares the case', async () => {
		const email = `activation-${crypto.randomUUID()}@example.test`
		await signUp(email)
		markPasswordResetAsActivation({ email, organizationName: 'Secours Val Test' })

		const sent = await requestReset(email)

		expect(sent?.subject.toLowerCase()).not.toContain('réinitialis')
		expect(sent?.html).toContain('Secours Val Test')
		expect(sent?.html).toContain('Administrateur')
	})

	it('still sends the unchanged reset-password email, same subject, when no activation is declared', async () => {
		const email = `forgot-password-${crypto.randomUUID()}@example.test`
		await signUp(email)

		const sent = await requestReset(email)

		expect(sent?.subject).toBe('Réinitialisation de votre mot de passe Faufil')
	})

	it('only applies the activation declared for the matching email (guards a stray concurrent reset)', async () => {
		const activationEmailAddr = `activation-guard-${crypto.randomUUID()}@example.test`
		const bystanderEmail = `bystander-${crypto.randomUUID()}@example.test`
		await signUp(activationEmailAddr)
		await signUp(bystanderEmail)
		markPasswordResetAsActivation({ email: activationEmailAddr, organizationName: 'Some Org' })

		const sent = await requestReset(bystanderEmail)

		expect(sent?.subject).toBe('Réinitialisation de votre mot de passe Faufil')
	})

	it('mentions the link validity duration in both the activation and the reset case', async () => {
		const activationAddr = `expiry-activation-${crypto.randomUUID()}@example.test`
		await signUp(activationAddr)
		markPasswordResetAsActivation({ email: activationAddr, organizationName: 'Org' })
		const activationSent = await requestReset(activationAddr)
		expect(activationSent?.html).toMatch(/1 heure/)

		const resetAddr = `expiry-reset-${crypto.randomUUID()}@example.test`
		await signUp(resetAddr)
		const resetSent = await requestReset(resetAddr)
		expect(resetSent?.html).toMatch(/1 heure/)
	})

	it('uses a link label rather than the raw URL in both cases', async () => {
		const activationAddr = `label-activation-${crypto.randomUUID()}@example.test`
		await signUp(activationAddr)
		markPasswordResetAsActivation({ email: activationAddr, organizationName: 'Org' })
		const activationSent = await requestReset(activationAddr)
		expect(activationSent?.html).not.toContain(
			`>${activationSent?.html.match(/href="([^"]+)"/)?.[1]}<`,
		)

		const resetAddr = `label-reset-${crypto.randomUUID()}@example.test`
		await signUp(resetAddr)
		const resetSent = await requestReset(resetAddr)
		expect(resetSent?.html).not.toContain(`>${resetSent?.html.match(/href="([^"]+)"/)?.[1]}<`)
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
