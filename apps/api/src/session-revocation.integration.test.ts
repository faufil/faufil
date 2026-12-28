// The one thing that can't be tested from
// `packages/shared` alone: that a REAL HTTP request carrying a revoked cookie
// actually gets `SESSION_REVOKED` out of the wire, distinguishable from an
// ordinary/never-existed token's plain `401`. `packages/shared`'s own test suite
// covers `protectedProcedure`'s branching and the tombstone lookup in isolation;
// this closes the loop through `apps/api/src/context.ts` and the real
// `app.request` path (Hono's fetch-based test helper, same idiom as
// `index.integration.test.ts`).
import { auth, db, eq, pool, sessions } from '@faufil/db'
import { extractPresentedSessionToken, revokeSession } from '@faufil/shared'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from './index'

afterAll(async () => {
	await pool.end()
})

async function signUpAndGetCookie(): Promise<{ userId: string; cookie: string }> {
	const email = `session-revoked-http-${crypto.randomUUID()}@example.test`
	const password = 'correct-horse-battery-staple'
	const signUp = await auth.api.signUpEmail({ body: { email, password, name: 'HTTP Revoke Test' } })
	const signInResponse = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
	const setCookie = signInResponse.headers.get('set-cookie')
	if (!setCookie) throw new Error('signInEmail did not set a session cookie')
	return { userId: signUp.user.id, cookie: setCookie.split(';')[0] as string }
}

describe('SESSION_REVOKED vs ordinary 401, over real HTTP', () => {
	it('a never-existed session cookie gets a plain UNAUTHORIZED, with no sessionRevokedCode', async () => {
		const res = await app.request('/trpc/session.listMine', {
			headers: { cookie: 'better-auth.session_token=never-existed-token.somesignature' },
		})

		expect(res.status).toBe(401)
		const body = (await res.json()) as { error: { data?: { sessionRevokedCode?: string } } }
		expect(body.error.data?.sessionRevokedCode).toBeUndefined()
	})

	it('a revoked session cookie gets SESSION_REVOKED — the same request worked before revocation', async () => {
		const { userId, cookie } = await signUpAndGetCookie()

		const beforeRevoke = await app.request('/trpc/session.listMine', { headers: { cookie } })
		expect(beforeRevoke.status).toBe(200)

		// `signUpEmail` auto-signs-in (its own session row) and the explicit
		// `signInEmail` above creates a SECOND row — an arbitrary `userId` lookup
		// could grab either. Extract the literal token the presented cookie carries
		// (the same helper `apps/api/src/context.ts` uses) and match on it exactly.
		const presentedToken = extractPresentedSessionToken(new Headers({ cookie }))
		if (!presentedToken) throw new Error('could not extract a token from the sign-in cookie')
		const [session] = await db.select().from(sessions).where(eq(sessions.token, presentedToken))
		if (!session) throw new Error('no session row matches the sign-in cookie token')
		const revoked = await revokeSession(session.id, userId)
		expect(revoked).not.toBeNull()

		const afterRevoke = await app.request('/trpc/session.listMine', { headers: { cookie } })
		expect(afterRevoke.status).toBe(401)
		const body = (await afterRevoke.json()) as { error: { data?: { sessionRevokedCode?: string } } }
		expect(body.error.data?.sessionRevokedCode).toBe('SESSION_REVOKED')
	})
})
