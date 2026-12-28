// An Application authorized by a person, end to end on PostgreSQL over the
// real HTTP surface: sign-in with the code, consent, code, token, refresh, and every
// refusal the acceptance criteria name.
import {
	auth,
	db,
	eq,
	hashApplicationToken,
	instanceAuditLog,
	oauthAccessTokens,
	oauthRefreshTokens,
	pool,
	verifications,
	verifyApplicationAccessToken,
} from '@faufil/db'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { APPLICATION_CLOSED_AUTH_PATHS } from './application-closed-routes'
import {
	ALL_SCOPES,
	COORDINATION_ORIGIN,
	CookieJar,
	type Tokens,
	authorizeApplication,
	authorizeUrl,
	createPerson,
	exchangeCode,
	getAuthorize,
	location,
	loopbackRedirect,
	oauthQuery,
	pkce,
	postConsent,
	refresh,
	signInWithTwoFactor,
} from './application-oauth-test-helpers'
import { app } from './index'

afterAll(async () => {
	await pool.end()
})

async function trpc(path: string, headers: Record<string, string>, input?: unknown) {
	return app.request(`/trpc/${path}`, {
		method: input === undefined ? 'GET' : 'POST',
		headers: { 'content-type': 'application/json', ...headers },
		body: input === undefined ? undefined : JSON.stringify(input),
	})
}

describe('Application authorization', () => {
	it('runs sign-in with the code, consent, code, token and refresh on a free loopback port', async () => {
		const person = await createPerson()
		const jar = new CookieJar()
		const redirectUri = loopbackRedirect()
		const { verifier, challenge } = pkce()

		const login = location(await getAuthorize({ redirectUri, challenge }, jar))
		expect(`${login.origin}${login.pathname}`).toBe(`${COORDINATION_ORIGIN}/login`)

		const consentPage = new URL(await signInWithTwoFactor(person, jar, oauthQuery(login)))
		expect(`${consentPage.origin}${consentPage.pathname}`).toBe(
			`${COORDINATION_ORIGIN}/oauth/consent`,
		)
		expect(consentPage.searchParams.get('client_id')).toBe('faufil-qgis')

		const consent = await postConsent(jar, oauthQuery(consentPage))
		expect(consent.status).toBe(200)
		const back = new URL(((await consent.json()) as { url: string }).url)
		expect(`${back.origin}${back.pathname}`).toBe(redirectUri)
		expect(back.searchParams.get('state')).toBe('state-1')
		const code = back.searchParams.get('code') ?? ''

		const tokenResponse = await exchangeCode(code, redirectUri, verifier)
		expect(tokenResponse.status).toBe(200)
		const tokens = (await tokenResponse.json()) as Tokens & { expires_in: number }
		expect(tokens.access_token).toMatch(/^fat_/)
		expect(tokens.refresh_token).toMatch(/^frt_/)
		expect(tokens.expires_in).toBe(3600)
		expect(tokens.scope.split(' ').sort()).toEqual(ALL_SCOPES.split(' ').sort())

		expect(await verifyApplicationAccessToken(tokens.access_token)).toEqual({
			userId: person.userId,
			clientId: 'faufil-qgis',
			scopes: expect.arrayContaining(['operations:read', 'positions:read']),
		})

		const renewed = await refresh(tokens.refresh_token)
		expect(renewed.status).toBe(200)
		const next = (await renewed.json()) as Tokens
		expect(await verifyApplicationAccessToken(next.access_token)).not.toBeNull()
		const [stored] = await db
			.select({ expiresAt: oauthRefreshTokens.expiresAt })
			.from(oauthRefreshTokens)
			.where(eq(oauthRefreshTokens.token, hashApplicationToken(next.refresh_token.slice(4))))
		const ninetyDays = 90 * 24 * 60 * 60 * 1000
		expect(Math.abs((stored?.expiresAt?.getTime() ?? 0) - Date.now() - ninetyDays)).toBeLessThan(
			60_000,
		)

		const audit = await db
			.select({ action: instanceAuditLog.action })
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, person.userId))
		expect(audit.map((row) => row.action)).toContain('application.authorized')
	})

	it('asks for consent again at the next sign-in of the public Application, even prompt=none', async () => {
		const person = await createPerson()
		const { jar } = await authorizeApplication(person)

		for (const prompt of [undefined, 'none']) {
			const again = location(await getAuthorize({ redirectUri: loopbackRedirect(), prompt }, jar))
			expect(`${again.origin}${again.pathname}`).toBe(`${COORDINATION_ORIGIN}/oauth/consent`)
		}
	})

	it('asks for consent again when the authorization request comes as a POST', async () => {
		const person = await createPerson()
		const { jar } = await authorizeApplication(person)
		const body = authorizeUrl({ redirectUri: loopbackRedirect(), prompt: 'none' }).split('?')[1]
		const response = await app.request('/api/auth/oauth2/authorize', {
			method: 'POST',
			headers: {
				'content-type': 'application/x-www-form-urlencoded',
				cookie: jar.header(),
				origin: COORDINATION_ORIGIN,
			},
			body,
		})
		const page = location(response)
		expect(`${page.origin}${page.pathname}`).toBe(`${COORDINATION_ORIGIN}/oauth/consent`)
	})

	it('refuses: no PKCE, a replayed code, an unknown redirect address, a scope the Application lacks', async () => {
		const person = await createPerson()
		const jar = new CookieJar()
		const redirectUri = loopbackRedirect()

		const noPkce = location(await getAuthorize({ redirectUri, challenge: null }, jar))
		expect(noPkce.searchParams.get('error')).toBe('invalid_request')
		expect(`${noPkce.origin}${noPkce.pathname}`).toBe(redirectUri)

		for (const unknown of ['https://attacker.example/callback', 'http://127.0.0.1:4000/other']) {
			const refused = location(await getAuthorize({ redirectUri: unknown }, jar))
			expect(refused.origin).not.toBe(new URL(unknown).origin)
			expect(refused.searchParams.get('error')).toBe('invalid_redirect')
		}

		for (const scope of ['openid', 'operations:read admin:write']) {
			const refused = location(await getAuthorize({ redirectUri, scope }, jar))
			expect(refused.searchParams.get('error')).toBe('invalid_scope')
		}

		const { verifier, challenge } = pkce()
		const login = location(await getAuthorize({ redirectUri, challenge }, jar))
		const consentPage = new URL(await signInWithTwoFactor(person, jar, oauthQuery(login)))
		const consent = await postConsent(jar, oauthQuery(consentPage))
		const code =
			new URL(((await consent.json()) as { url: string }).url).searchParams.get('code') ?? ''
		expect((await exchangeCode(code, redirectUri, verifier)).status).toBe(200)
		const replay = await exchangeCode(code, redirectUri, verifier)
		expect(replay.status).toBe(400)
		expect(await replay.json()).toMatchObject({ error: 'invalid_grant' })
	})

	it('sends "Refuser" back to the Application as access_denied', async () => {
		const person = await createPerson()
		const jar = new CookieJar()
		const redirectUri = loopbackRedirect()
		const login = location(await getAuthorize({ redirectUri }, jar))
		const consentPage = new URL(await signInWithTwoFactor(person, jar, oauthQuery(login)))
		const refused = await postConsent(jar, oauthQuery(consentPage), false)
		const back = new URL(((await refused.json()) as { url: string }).url)
		expect(`${back.origin}${back.pathname}`).toBe(redirectUri)
		expect(back.searchParams.get('error')).toBe('access_denied')
	})

	it('cuts the access and refresh tokens at the next call after application.revoke', async () => {
		const person = await createPerson()
		const { jar, tokens } = await authorizeApplication(person)

		const listed = await trpc('application.listMine', { cookie: jar.header() })
		const [entry] = ((await listed.json()) as { result: { data: Array<Record<string, unknown>> } })
			.result.data
		expect(entry).toMatchObject({
			clientId: 'faufil-qgis',
			name: 'QGIS',
			permissions: [
				'operations:read',
				'layers:read',
				'layers:write',
				'positions:read',
				'places:read',
			],
		})
		expect(entry?.lastUsedAt).not.toBeNull()

		const revoked = await trpc(
			'application.revoke',
			{ cookie: jar.header() },
			{ clientId: 'faufil-qgis' },
		)
		expect(revoked.status).toBe(200)

		expect(await verifyApplicationAccessToken(tokens.access_token)).toBeNull()
		expect((await refresh(tokens.refresh_token)).status).toBe(400)
		const after = await trpc('application.listMine', { cookie: jar.header() })
		expect(((await after.json()) as { result: { data: unknown[] } }).result.data).toEqual([])

		const audit = await db
			.select({ action: instanceAuditLog.action, targetId: instanceAuditLog.targetId })
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, person.userId))
		expect(audit).toContainEqual({ action: 'application.revoked', targetId: 'faufil-qgis' })

		const again = await trpc(
			'application.revoke',
			{ cookie: jar.header() },
			{ clientId: 'faufil-qgis' },
		)
		expect(again.status).toBe(404)
	})

	it("returning the refresh token at /oauth2/revoke also cuts that connection's access tokens", async () => {
		const person = await createPerson()
		const { tokens } = await authorizeApplication(person)

		const response = await app.request('/api/auth/oauth2/revoke', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				client_id: 'faufil-qgis',
				token: tokens.refresh_token,
				token_type_hint: 'refresh_token',
			}).toString(),
		})
		expect(response.status).toBe(200)
		expect(await verifyApplicationAccessToken(tokens.access_token)).toBeNull()
		expect((await refresh(tokens.refresh_token)).status).toBe(400)
	})

	it('a token of an Application opens neither /trpc, /mcp, /api/uploads nor a session', async () => {
		const person = await createPerson()
		const { tokens } = await authorizeApplication(person)
		const bearer = { authorization: `Bearer ${tokens.access_token}` }

		expect((await trpc('application.listMine', bearer)).status).toBe(401)
		expect((await trpc('session.listMine', bearer)).status).toBe(401)
		const mcp = await app.request('/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				...bearer,
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
		})
		expect(mcp.status).toBe(401)
		const upload = await app.request('/api/uploads', { method: 'POST', headers: bearer })
		expect(upload.status).toBe(401)
		const session = await app.request('/api/auth/get-session', { headers: bearer })
		expect(await session.json()).toBeNull()
	})

	it('keeps no token in clear in the database nor in the logs', async () => {
		const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
			vi.spyOn(console, level),
		)
		const person = await createPerson()
		const { tokens } = await authorizeApplication(person)
		const renewed = (await (await refresh(tokens.refresh_token)).json()) as Tokens
		const secrets = [tokens, renewed].flatMap((set) => [
			set.access_token,
			set.access_token.slice(4),
			set.refresh_token,
			set.refresh_token.slice(4),
		])

		const rows = JSON.stringify([
			await db.select().from(oauthAccessTokens).where(eq(oauthAccessTokens.userId, person.userId)),
			await db
				.select()
				.from(oauthRefreshTokens)
				.where(eq(oauthRefreshTokens.userId, person.userId)),
			await db.select().from(verifications),
		])
		const logged = JSON.stringify(spies.flatMap((spy) => spy.mock.calls))
		for (const secret of secrets) {
			expect(rows).not.toContain(secret)
			expect(logged).not.toContain(secret)
		}
		for (const spy of spies) spy.mockRestore()
	})

	it('answers 403 on every client-management and consent route of the module', async () => {
		const person = await createPerson()
		const { jar } = await authorizeApplication(person)
		for (const path of APPLICATION_CLOSED_AUTH_PATHS) {
			for (const suffix of ['', '/']) {
				const response = await app.request(`/api/auth${path}${suffix}`, {
					method: 'POST',
					headers: { 'content-type': 'application/json', cookie: jar.header() },
					body: JSON.stringify({
						client_id: 'faufil-qgis',
						redirect_uris: ['https://x.example/cb'],
					}),
				})
				expect(response.status, path).toBe(403)
			}
		}
	})

	it('cuts every Application on a password change', async () => {
		const person = await createPerson()
		const { jar, tokens } = await authorizeApplication(person)
		const response = await app.request('/api/auth/change-password', {
			method: 'POST',
			headers: { 'content-type': 'application/json', cookie: jar.header() },
			body: JSON.stringify({
				currentPassword: 'correct-horse-battery-staple',
				newPassword: 'another-horse-battery-staple',
			}),
		})
		expect(response.status).toBe(200)
		expect(await verifyApplicationAccessToken(tokens.access_token)).toBeNull()
		expect((await refresh(tokens.refresh_token)).status).toBe(400)
		const audit = await db
			.select({ action: instanceAuditLog.action, metadata: instanceAuditLog.metadata })
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, person.userId))
		expect(audit).toContainEqual({
			action: 'application.revoked',
			metadata: { origin: 'web', reason: 'passwordChanged' },
		})
	})

	it('a token without offline_access ends with the sign-in it came from', async () => {
		const person = await createPerson()
		const { jar, tokens } = await authorizeApplication(person, 'layers:read')
		expect(await verifyApplicationAccessToken(tokens.access_token)).not.toBeNull()
		const signOut = await app.request('/api/auth/sign-out', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				cookie: jar.header(),
				origin: COORDINATION_ORIGIN,
			},
			body: '{}',
		})
		expect(signOut.status).toBe(200)
		expect(await verifyApplicationAccessToken(tokens.access_token)).toBeNull()
	})

	it('cuts every Application on "sign out of every device"', async () => {
		const person = await createPerson()
		const { jar, tokens } = await authorizeApplication(person)
		// Closed over HTTP: the hook also runs on the server-side call.
		const response = await auth.api.revokeSessions({
			headers: new Headers({ cookie: jar.header() }),
		})
		expect(response.status).toBe(true)
		expect(await verifyApplicationAccessToken(tokens.access_token)).toBeNull()
		expect((await refresh(tokens.refresh_token)).status).toBe(400)
	})
})
