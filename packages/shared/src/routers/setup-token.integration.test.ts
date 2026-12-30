// The first-run wizard asks for the setup token. The shared test database always
// has accounts, so the wizard is made available here by replacing the availability check,
// and account creation is replaced so the test never creates a first Admin.
import { pool } from '@faufil/db'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { appRouter } from '../router'
import { setupToken } from '../setup-token'
import { createCallerFactory } from '../trpc'
import type { Context } from '../trpc-context'

vi.mock('./setup-availability', () => ({ firstAdminSetupAvailable: async () => true }))
const createFirstAccount = vi.fn(async () => {
	throw new Error('REACHED_ACCOUNT_CREATION')
})
vi.mock('./setup-account', () => ({ createFirstAccount: () => createFirstAccount() }))

const caller = createCallerFactory(appRouter)({ session: null } satisfies Context)

const input = (token: string) => ({
	name: 'First Admin',
	email: `first-admin-${crypto.randomUUID()}@example.test`,
	password: 'correct-horse-battery-staple',
	organizationName: 'First Org',
	organizationTag: `FO-${crypto.randomUUID()}`,
	setupToken: token,
})

beforeEach(() => {
	createFirstAccount.mockClear()
})
afterEach(() => vi.unstubAllEnvs())
afterAll(async () => {
	await pool.end()
})

describe('setup.createFirstAdmin and its token', () => {
	it('refuses a wrong token before creating anything', async () => {
		await expect(caller.setup.createFirstAdmin(input('guess'))).rejects.toThrowError(
			'SETUP_TOKEN_INVALID',
		)
		expect(createFirstAccount).not.toHaveBeenCalled()
	})

	it('goes on with the token generated for this process', async () => {
		await expect(caller.setup.createFirstAdmin(input(setupToken()))).rejects.toThrowError(
			'REACHED_ACCOUNT_CREATION',
		)
		expect(createFirstAccount).toHaveBeenCalledOnce()
	})

	it('takes FAUFIL_SETUP_TOKEN when it is set, and only that', async () => {
		const generated = setupToken()
		vi.stubEnv('FAUFIL_SETUP_TOKEN', 'operator-chosen-token-123')

		await expect(caller.setup.createFirstAdmin(input(generated))).rejects.toThrowError(
			'SETUP_TOKEN_INVALID',
		)
		await expect(
			caller.setup.createFirstAdmin(input('operator-chosen-token-123')),
		).rejects.toThrowError('REACHED_ACCOUNT_CREATION')
	})
})
