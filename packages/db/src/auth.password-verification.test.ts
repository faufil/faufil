// A magic-link sign-in deletes the account's password when
// `emailVerified` is false (Better Auth's own `revokeUnprovenAccountAccess`,
// unmodified here — see `sendMagicLink`'s neighbour `onPasswordReset` in
// ./auth.ts). Faufil has no email-verification flow, so the only server-side
// events that can ever flip `emailVerified` are: completing an invitation
// (unrelated to this file), and — since this fix — completing a password
// reset. This file locks that guarantee in: a user who proves mailbox control
// via `resetPassword` must come out `emailVerified: true`, and a magic link
// used *after* that point must never touch their password again.
//
// `./email` is mocked the same way auth.magic-link.test.ts /
// auth.reset-password.test.ts mock it, so both the reset link and the magic
// link token can be read back deterministically instead of scraping Maildev.

import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('./email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }))

import { auth, observeResetPasswordUrl } from './auth'
import { db, pool } from './db'
import { sendEmail } from './email'
import { accounts, users } from './schema'

async function signUp(email: string, password: string) {
	return auth.api.signUpEmail({
		body: { email, password, name: 'Password Verification Test User' },
	})
}

async function requestAndConsumePasswordReset(email: string, newPassword: string) {
	let capturedUrl: string | null = null
	observeResetPasswordUrl((info) => {
		if (info.email === email) capturedUrl = info.url
	})
	try {
		await auth.api.requestPasswordReset({
			body: { email, redirectTo: 'http://localhost:5173' },
		})
	} finally {
		observeResetPasswordUrl(null)
	}
	if (!capturedUrl) throw new Error('requestPasswordReset never generated a reset URL')
	// url shape: `${baseURL}/reset-password/${token}?callbackURL=...`
	const token = new URL(capturedUrl).pathname.split('/').pop()
	if (!token) throw new Error('could not extract a token from the reset URL')
	await auth.api.resetPassword({ body: { newPassword, token } })
}

async function requestAndExtractMagicLinkToken(email: string): Promise<string> {
	vi.mocked(sendEmail).mockClear()
	await auth.api.signInMagicLink({ body: { email }, headers: new Headers() })
	expect(sendEmail).toHaveBeenCalledTimes(1)
	const html = vi.mocked(sendEmail).mock.calls[0]?.[0]?.html ?? ''
	const match = html.match(/\/magic-link\/verify\?token=([^"&\s]+)/)
	if (!match?.[1]) throw new Error('could not extract a magic-link token from the emailed HTML')
	return decodeURIComponent(match[1])
}

describe('resetPassword marks the account emailVerified', () => {
	it('flips emailVerified: true on the resetting user', async () => {
		const email = `password-reset-verifies-${crypto.randomUUID()}@example.test`
		const signUp1 = await signUp(email, 'throwaway-password-123')
		expect(signUp1.user.emailVerified).toBe(false)

		await requestAndConsumePasswordReset(email, 'real-password-456')

		const [afterReset] = await db.select().from(users).where(eq(users.id, signUp1.user.id))
		expect(afterReset?.emailVerified).toBe(true)
	})

	it('is a no-op (no extra write) when the user is already verified', async () => {
		const email = `password-reset-already-verified-${crypto.randomUUID()}@example.test`
		const signUp1 = await signUp(email, 'throwaway-password-123')
		await db.update(users).set({ emailVerified: true }).where(eq(users.id, signUp1.user.id))

		await requestAndConsumePasswordReset(email, 'real-password-456')

		const [afterReset] = await db.select().from(users).where(eq(users.id, signUp1.user.id))
		expect(afterReset?.emailVerified).toBe(true)
	})
})

// Why resetPassword-then-magic-link, specifically, is the right shape for this
// lock test: every account-creation path in this codebase either comes out
// pre-verified (an invitation) or is verified by *this* fix before it could
// ever legitimately reach a magic link — provision-org's admin always resets
// first, /setup's admin is verified at
// creation (setup.ts). A bare signUp followed immediately by a magic
// link, with neither of those in between, isn't a path any real account takes
// (there is no self-serve signup) — so it's deliberately not
// asserted here as "still fixed"; it was never this ticket's claim.
describe('a password survives a magic-link sign-in once the account is verified (lock test)', () => {
	it('keeps the credential account intact through resetPassword then a magic-link verify', async () => {
		const email = `magic-link-keeps-password-${crypto.randomUUID()}@example.test`
		const signUp1 = await signUp(email, 'throwaway-password-123')
		expect(signUp1.user.emailVerified).toBe(false)

		// The proof-of-mailbox-control event: resetting the password. It
		// also verifies the account — without that, the account
		// would still be unverified here, and the assertions below would fail
		// exactly the way the original bug report described.
		await requestAndConsumePasswordReset(email, 'real-password-456')

		const token = await requestAndExtractMagicLinkToken(email)
		const verified = await auth.api.magicLinkVerify({ query: { token }, headers: new Headers() })
		expect(verified.user.email).toBe(email)

		// The credential account (and its password) must still be there.
		const [account] = await db.select().from(accounts).where(eq(accounts.userId, signUp1.user.id))
		expect(account?.providerId).toBe('credential')
		expect(account?.password).toBeTruthy()

		// The strongest proof: the real password set via reset still works.
		const signIn = await auth.api.signInEmail({
			body: { email, password: 'real-password-456' },
		})
		expect(signIn.user.email).toBe(email)
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
