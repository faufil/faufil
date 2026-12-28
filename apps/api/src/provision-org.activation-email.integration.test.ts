// Proves the wiring as well as the mechanism: `provisionOrg` must actually declare
// its brand-new admin's reset as an activation (packages/db's auth.activation-email.test.ts
// covers `sendResetPassword`'s own subject/body choice once that's declared). `@faufil/db/src/
// email` resolves, through the pnpm workspace symlink, to the exact same file
// `packages/db/src/auth.ts` imports as `./email` — mocking it here intercepts the same send
// the CLI triggers, unlike the rest of this app's tests (see join-account.integration.test.ts),
// which deliberately let email hit the local Maildev.

import { pool } from '@faufil/db'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@faufil/db/src/email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }))

import { sendEmail } from '@faufil/db/src/email'
import { provisionOrg } from './provision-org'

const RESET_REDIRECT = 'http://localhost:5173/reset-password'
const uniqueEmail = () => `provision-activation-${crypto.randomUUID()}@example.test`
const uniqueTag = () => `PA${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`

afterEach(() => {
	vi.mocked(sendEmail).mockClear()
})

afterAll(async () => {
	await pool.end()
})

describe('provisionOrg sends an activation email, not a "forgot password" one', () => {
	it("names the organization and doesn't mention réinitialisation in the subject", async () => {
		const email = uniqueEmail()

		await provisionOrg({
			adminEmail: email,
			adminName: 'Jane Doe',
			name: 'Secours Val Activation Test',
			tag: uniqueTag(),
			tier: 'FREE',
			resetRedirectTo: RESET_REDIRECT,
		})

		expect(sendEmail).toHaveBeenCalledTimes(1)
		const sent = vi.mocked(sendEmail).mock.calls[0]?.[0]
		expect(sent?.to).toBe(email)
		expect(sent?.subject.toLowerCase()).not.toContain('réinitialis')
		expect(sent?.html).toContain('Secours Val Activation Test')
	})
})
