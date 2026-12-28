// An audit measured signInMagicLink's response time the same way as
// requestPasswordReset's (~177ms against ~129ms across existing/unknown addresses),
// because it awaited the SMTP round trip too. Fixed by no longer awaiting the send in
// ./auth.ts's sendMagicLink hook. Better Auth's own magic-link route always calls the
// hook regardless of whether the email is known (no existence check happens until
// verification, not at request time), so both branches below only need to each stay
// fast against a deliberately slow mocked send — there is no existing-vs-unknown
// branching left to compare.

import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('./email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }))

import { auth } from './auth'
import { pool } from './db'
import { sendEmail } from './email'

async function signUp(email: string) {
	await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Magic Link Timing Test User' },
	})
}

describe('signInMagicLink does not wait on email delivery before responding', () => {
	it('responds well before a slow email send settles, for both an existing and an unknown address', async () => {
		const SLOW_SEND_MS = 500

		const existingEmail = `magic-link-timing-existing-${crypto.randomUUID()}@example.test`
		await signUp(existingEmail)
		vi.mocked(sendEmail).mockImplementationOnce(
			() => new Promise((resolve) => setTimeout(resolve, SLOW_SEND_MS)),
		)
		const existingStart = Date.now()
		const existingResult = await auth.api.signInMagicLink({
			body: { email: existingEmail },
			headers: new Headers(),
		})
		const existingElapsed = Date.now() - existingStart
		expect(existingResult.status).toBe(true)

		const unknownEmail = `magic-link-timing-unknown-${crypto.randomUUID()}@example.test`
		vi.mocked(sendEmail).mockImplementationOnce(
			() => new Promise((resolve) => setTimeout(resolve, SLOW_SEND_MS)),
		)
		const unknownStart = Date.now()
		const unknownResult = await auth.api.signInMagicLink({
			body: { email: unknownEmail },
			headers: new Headers(),
		})
		const unknownElapsed = Date.now() - unknownStart
		expect(unknownResult.status).toBe(true)

		expect(existingElapsed).toBeLessThan(SLOW_SEND_MS / 2)
		expect(unknownElapsed).toBeLessThan(SLOW_SEND_MS / 2)
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
