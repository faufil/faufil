// The two behaviors packages/db/src/auth.ts's `sendMagicLink` branches
// on: App Terrain's `metadata.client: 'field'` marker gets a Universal
// Link/App Link (`https://` on the fixed `UNIVERSAL_LINK_DOMAIN`,
// replacing the earlier bare `faufil://verify` scheme) whose token must still
// verify directly into a session without a `callbackURL` — the mechanism the
// whole mobile flow depends on, unchanged by the link format change; App PC's plain request
// keeps getting Better Auth's own web `url`. `./email` is mocked (matching
// email.test.ts's own pattern for this module) so the token can be read back
// deterministically instead of scraping maildev — no real-SMTP/Maildev
// integration convention actually exists elsewhere in this repo for
// email-sending paths (checked directly), so this mirrors the one real
// precedent that does (this same file, in its earlier form) rather than inventing one.

import { MAGIC_LINK_FIELD_CLIENT, UNIVERSAL_LINK_DOMAIN } from '@faufil/domain'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('./email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }))

import { auth } from './auth'
import { pool } from './db'
import { sendEmail } from './email'

async function signUp(email: string) {
	await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Magic Link Test User' },
	})
}

describe('magicLink sendMagicLink branching', () => {
	it('a field-marked request emails a Universal Link whose token verifies directly into a session (no callbackURL)', async () => {
		const email = `magic-link-field-${crypto.randomUUID()}@example.test`
		await signUp(email)
		vi.mocked(sendEmail).mockClear()

		const result = await auth.api.signInMagicLink({
			body: { email, metadata: { client: MAGIC_LINK_FIELD_CLIENT } },
			headers: new Headers(),
		})
		expect(result.status).toBe(true)

		expect(sendEmail).toHaveBeenCalledTimes(1)
		const html = vi.mocked(sendEmail).mock.calls[0]?.[0]?.html ?? ''
		const escapedDomain = UNIVERSAL_LINK_DOMAIN.replace(/\./g, '\\.')
		const match = html.match(new RegExp(`https://${escapedDomain}/verify\\?token=([^"&\\s]+)`))
		expect(match).not.toBeNull()
		const token = decodeURIComponent(match?.[1] ?? '')

		const verified = await auth.api.magicLinkVerify({
			query: { token },
			headers: new Headers(),
		})
		expect(verified.user.email).toBe(email)
		expect(typeof verified.session.token).toBe('string')
	})

	it("a plain request (App PC's, with callbackURL) keeps getting the default web url, not a Universal Link", async () => {
		const email = `magic-link-web-${crypto.randomUUID()}@example.test`
		await signUp(email)
		vi.mocked(sendEmail).mockClear()

		await auth.api.signInMagicLink({
			body: { email, callbackURL: 'http://localhost:5173' },
			headers: new Headers(),
		})

		expect(sendEmail).toHaveBeenCalledTimes(1)
		const html = vi.mocked(sendEmail).mock.calls[0]?.[0]?.html ?? ''
		expect(html).not.toContain(UNIVERSAL_LINK_DOMAIN)
		expect(html).toContain('/magic-link/verify')
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
