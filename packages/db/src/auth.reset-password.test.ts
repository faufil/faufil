// The address a password-reset request ends up emailing, through
// `auth.handler`, for App Coordination, an up-to-date App Terrain and an older
// one. No email may lead to `faufil://reset-password`: any app on
// the phone can declare that scheme. The pure rules live in auth-reset-password-link.ts
// and its own test; this one checks they are what `sendResetPassword` actually emails.
//
// Better Auth defaults `skipOriginCheck` to `true` under a test runner
// (`context/create-context.mjs`), so originCheck never runs here: which `redirectTo`
// is trusted where is asserted on `resetPasswordTrustedOrigins` instead. `./email` is
// mocked the same way auth.magic-link.test.ts mocks it.

import {
	LEGACY_RESET_PASSWORD_DEEP_LINK,
	RESET_PASSWORD_UNIVERSAL_LINK,
	serverConfig,
} from '@faufil/domain'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('./email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }))

import { auth } from './auth'
import { pool } from './db'
import { sendEmail } from './email'

async function emailedHtmlFor(redirectTo: string): Promise<string> {
	const email = `reset-password-${crypto.randomUUID()}@example.test`
	await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Reset Password Test User' },
	})
	vi.mocked(sendEmail).mockClear()

	const response = await auth.handler(
		new Request('http://localhost:3002/api/auth/request-password-reset', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email, redirectTo }),
		}),
	)
	expect(response.status).toBe(200)
	expect(sendEmail).toHaveBeenCalledTimes(1)
	return vi.mocked(sendEmail).mock.calls[0]?.[0]?.html ?? ''
}

describe('the emailed password-reset link', () => {
	it("keeps App Coordination's redirectTo in Better Auth's link", async () => {
		const html = await emailedHtmlFor('http://localhost:5173/reset-password')
		expect(html).toContain('/api/auth/reset-password/')
		expect(html).toContain(encodeURIComponent('http://localhost:5173/reset-password'))
		expect(html).not.toContain('faufil')
	})

	it('sends an up-to-date App Terrain to the verified https address', async () => {
		const html = await emailedHtmlFor(RESET_PASSWORD_UNIVERSAL_LINK)
		expect(html).toContain(`${RESET_PASSWORD_UNIVERSAL_LINK}?token=`)
		expect(html).not.toContain('faufil://')
	})

	it("sends an older App Terrain still asking for faufil:// to App Coordination's page", async () => {
		const html = await emailedHtmlFor(LEGACY_RESET_PASSWORD_DEEP_LINK)
		const webOrigin = serverConfig().webOrigins[0]
		expect(html).toContain(`${webOrigin}/reset-password?email=`)
		expect(html).toContain('&amp;token=') // The link is HTML-escaped
		expect(html).not.toContain('faufil://')
		expect(html).not.toContain(encodeURIComponent('faufil://'))
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
