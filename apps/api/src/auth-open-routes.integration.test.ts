// /api/auth/* is an allowlist: only the routes the apps call reach Better Auth.
import { auth, pool } from '@faufil/db'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '@faufil/shared/src/testing/router-harness'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { OPEN_AUTH_PATHS, PERSON_ONLY_AUTH_PATHS, isOpenAuthPath } from './auth-open-routes'
import { app } from './index'
import {
	publicLinkExchangeRateLimited,
	publicLinkExchangeRouteRateLimited,
} from './operation-public-link-exchange'

afterAll(async () => {
	await pool.end()
})

const ORIGIN = 'http://localhost:5173'

async function post(path: string, cookie?: string, body: unknown = {}): Promise<Response> {
	return app.request(`/api/auth${path}`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Origin: ORIGIN,
			...(cookie ? { Cookie: cookie } : {}),
		},
		body: JSON.stringify(body),
	})
}

async function errorOf(response: Response): Promise<string | undefined> {
	const body = (await response.json().catch(() => ({}))) as { error?: string } | null
	return body?.error
}

async function signIn(): Promise<string> {
	const email = `auth-open-routes-${crypto.randomUUID()}@example.test`
	const password = 'correct-horse-battery-staple'
	await auth.api.signUpEmail({ body: { email, password, name: 'Open Routes Test' } })
	const res = await post('/sign-in/email', undefined, { email, password })
	const setCookie = res.headers.get('set-cookie')
	if (!setCookie) throw new Error('sign-in did not set a session cookie')
	return setCookie.split(';')[0] as string
}

async function publicLinkCookie(): Promise<string> {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const caller = createCaller(ctx)
	const operation = await caller.operation.create({
		name: 'Open Routes Op',
		owningOrganizationId: org.id,
		type: 'TRAINING',
	})
	const link = await caller.operationPublicLink.create({
		operationId: operation.id,
		label: 'Open Routes Visitor',
	})
	const res = await app.request('/api/operation-public-link/exchange', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ operationId: operation.id, secret: link.secret }),
	})
	const setCookie = res.headers.get('set-cookie')
	if (!setCookie) throw new Error('the exchange did not set a session cookie')
	return setCookie.split(';')[0] as string
}

const ORGANIZATION_ROUTES = [
	'/organization/create',
	'/organization/update',
	'/organization/delete',
	'/organization/update-member-role',
	'/organization/remove-member',
	'/organization/invite-member',
	'/organization/accept-invitation',
	'/organization/leave',
	'/organization/set-active',
]

describe('/api/auth/* allowlist', () => {
	it('lists exactly the routes the apps call', () => {
		expect([...OPEN_AUTH_PATHS].sort()).toEqual(
			[
				'/change-password',
				'/error',
				'/get-session',
				'/magic-link/verify',
				'/oauth2/authorize',
				'/oauth2/consent',
				'/oauth2/continue',
				'/oauth2/public-client',
				'/oauth2/revoke',
				'/oauth2/token',
				'/request-password-reset',
				'/reset-password',
				'/sign-in/email',
				'/sign-in/magic-link',
				'/sign-out',
				'/two-factor/disable',
				'/two-factor/enable',
				'/two-factor/generate-backup-codes',
				'/two-factor/verify-backup-code',
				'/two-factor/verify-totp',
				'/update-user',
			].sort(),
		)
	})

	it('matches case and trailing slashes, and the reset link with its token', () => {
		expect(isOpenAuthPath('/api/auth/Get-Session/')).toBe(true)
		expect(isOpenAuthPath('/api/auth/reset-password/abc123')).toBe(true)
		expect(isOpenAuthPath('/api/auth/sign-in/email/extra')).toBe(false)
		expect(isOpenAuthPath('/api/auth/organization/create')).toBe(false)
		expect(isOpenAuthPath('/api/authx/get-session')).toBe(false)
	})

	it('lets every listed route reach Better Auth', async () => {
		for (const path of OPEN_AUTH_PATHS) {
			const res = await post(path)
			expect(await errorOf(res), path).not.toBe('AUTH_ROUTE_CLOSED')
		}
	})

	it('answers 403 to a signed-in account on the organization module', async () => {
		const cookie = await signIn()
		for (const path of ORGANIZATION_ROUTES) {
			const res = await post(path, cookie, { name: 'Hors Faufil', slug: crypto.randomUUID() })
			expect(res.status, path).toBe(403)
			expect(await errorOf(res), path).toBe('AUTH_ROUTE_CLOSED')
		}
	})

	it('answers 403 on account deletion and session routes, which go through tRPC', async () => {
		const cookie = await signIn()
		for (const path of ['/delete-user', '/revoke-sessions', '/list-sessions', '/list-accounts']) {
			const res = await post(path, cookie)
			expect(res.status, path).toBe(403)
		}
		// The account is still there.
		const session = await app.request('/api/auth/get-session', { headers: { Cookie: cookie } })
		expect(await session.json()).not.toBeNull()
	})

	it('keeps update-user open for a real account', async () => {
		const cookie = await signIn()
		const res = await post('/update-user', cookie, { name: 'Nouveau nom' })
		expect(res.status).toBe(200)
	})

	describe("a public link's session", () => {
		beforeEach(() => {
			publicLinkExchangeRateLimited.reset()
			publicLinkExchangeRouteRateLimited.reset()
		})

		it('reads its session but cannot change or delete the shared account', async () => {
			const cookie = await publicLinkCookie()
			const session = await app.request('/api/auth/get-session', { headers: { Cookie: cookie } })
			expect(await session.json()).not.toBeNull()

			for (const path of PERSON_ONLY_AUTH_PATHS) {
				const res = await post(path, cookie, { name: 'Renommé', password: 'x' })
				expect(res.status, path).toBe(403)
				expect(await errorOf(res), path).toBe('PUBLIC_LINK_ACCOUNT')
			}
			expect((await post('/delete-user', cookie)).status).toBe(403)
		})
	})
})
