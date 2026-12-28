// `hasPassword`/`setPassword`, the door out for an account with no
// `credential` row: never had a password (a shell/join-account, or a
// magic-link-only sign-in), or lost one to a magic link, which used to delete it.
// Both procedures need a real session *and* real request headers
// (they call `auth.api.listUserAccounts`/`auth.api.setPassword`, which
// re-resolve the session from headers rather than trusting `ctx.session`),
// so the fixture below signs in over `auth.api.signInEmail` with
// `asResponse: true` to get an actual `Set-Cookie`, the same shape App PC's
// real HTTP requests carry.

import { and, auth, db, eq, pool, sessions, accounts as usersAccounts } from '@faufil/db'
import type { TRPCError } from '@trpc/server'
import type { Session, User } from 'better-auth'
import { afterAll, describe, expect, it } from 'vitest'

import { appRouter } from '../router'
import { createCallerFactory } from '../trpc'
import type { Context } from '../trpc-context'

const createCaller = createCallerFactory(appRouter)

async function signUpAndBuildContext(email: string, password: string): Promise<Context> {
	const signUp = await auth.api.signUpEmail({
		body: { email, password, name: 'Account Test User' },
	})

	const signInResponse = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
	const setCookie = signInResponse.headers.get('set-cookie')
	if (!setCookie) throw new Error('signInEmail did not set a session cookie')
	const cookie = setCookie.split(';')[0] as string

	const [session] = await db.select().from(sessions).where(eq(sessions.userId, signUp.user.id))
	if (!session) throw new Error('no session row created by signInEmail')

	return {
		session: { session: session as unknown as Session, user: signUp.user as unknown as User },
		headers: new Headers({ cookie }),
	}
}

describe('account.hasPassword / account.setPassword', () => {
	it('hasPassword is true right after signUpEmail (a credential account always exists there)', async () => {
		const email = `account-haspw-true-${crypto.randomUUID()}@example.test`
		const context = await signUpAndBuildContext(email, 'correct-horse-battery-staple')

		const hasPassword = await createCaller(context).account.hasPassword()
		expect(hasPassword).toBe(true)
	})

	it('setPassword refuses (CONFLICT) rather than silently overwriting an existing password', async () => {
		const email = `account-setpw-conflict-${crypto.randomUUID()}@example.test`
		const context = await signUpAndBuildContext(email, 'correct-horse-battery-staple')

		// Asserting on the actual TRPCError `code` as well as the message text:
		// the message alone wouldn't tell a regression in the PASSWORD_ALREADY_SET
		// → CONFLICT mapping (account.ts) apart from any other rejection reason.
		await expect(
			createCaller(context).account.setPassword({ newPassword: 'a-different-password-1' }),
		).rejects.toMatchObject({ code: 'CONFLICT' } satisfies Partial<TRPCError>)

		// Untouched — the original password still works.
		const signIn = await auth.api.signInEmail({
			body: { email, password: 'correct-horse-battery-staple' },
		})
		expect(signIn.user.email).toBe(email)
	})

	it('an account with no credential row: hasPassword is false, setPassword opens one', async () => {
		const email = `account-setpw-opens-${crypto.randomUUID()}@example.test`
		const context = await signUpAndBuildContext(email, 'throwaway-password-123')
		const userId = context.session?.user.id
		if (!userId) throw new Error('unreachable — context always carries a session here')

		// Mirrors the state a shell account (operation-invitation.ts) or a
		// magic-link-only sign-in leaves: no `credential` row, session intact.
		await db
			.delete(usersAccounts)
			.where(and(eq(usersAccounts.userId, userId), eq(usersAccounts.providerId, 'credential')))

		expect(await createCaller(context).account.hasPassword()).toBe(false)

		await createCaller(context).account.setPassword({ newPassword: 'brand-new-password-1' })

		expect(await createCaller(context).account.hasPassword()).toBe(true)
		const signIn = await auth.api.signInEmail({
			body: { email, password: 'brand-new-password-1' },
		})
		expect(signIn.user.email).toBe(email)
	})

	it('hasPassword/setPassword require a session (UNAUTHORIZED for an anonymous caller)', async () => {
		const anonymous: Context = { session: null }
		await expect(createCaller(anonymous).account.hasPassword()).rejects.toThrowError(
			/UNAUTHORIZED/i,
		)
		await expect(
			createCaller(anonymous).account.setPassword({ newPassword: 'irrelevant-password-1' }),
		).rejects.toThrowError(/UNAUTHORIZED/i)
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
