// An Application declared by the Instance Manager, end to end over HTTP. A website
// Application proves itself with its secret at the token endpoint, the stored hash is the
// only copy, and disabling it refuses its tokens and any new authorization.
import { auth, db, instanceManagers, pool, verifyApplicationAccessToken } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	CookieJar,
	PASSWORD,
	createPerson,
	getAuthorize,
	location,
	oauthQuery,
	pkce,
	postConsent,
	signInWithTwoFactor,
} from './application-oauth-test-helpers'
import { app } from './index'

afterAll(async () => {
	await pool.end()
})

const REDIRECT_URI = 'https://exemple.org/callback'
const SCOPE = 'operations:read layers:read offline_access'

async function managerCookie(): Promise<string> {
	const email = `application-declared-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: PASSWORD, name: 'Declared Application Test' },
	})
	await db.insert(instanceManagers).values({ userId: signUp.user.id })
	const response = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ email, password: PASSWORD }),
	})
	expect(response.status).toBe(200)
	return response.headers
		.getSetCookie()
		.map((cookie) => cookie.split(';')[0])
		.join('; ')
}

async function trpc(path: string, cookie: string, input: unknown) {
	const response = await app.request(`/trpc/${path}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', cookie },
		body: JSON.stringify(input),
	})
	expect(response.status).toBe(200)
	return ((await response.json()) as { result: { data: unknown } }).result.data
}

type Declared = { clientId: string; clientSecret: string }

async function declareWebsite(cookie: string): Promise<Declared> {
	return (await trpc('instanceApplication.declare', cookie, {
		name: 'Tableau de bord',
		kind: 'web',
		redirectUris: [REDIRECT_URI],
		permissions: ['operations:read', 'layers:read'],
	})) as Declared
}

function basic(clientId: string, secret: string): string {
	return `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`
}

async function postToken(authorization: string, fields: Record<string, string>) {
	return app.request('/api/auth/oauth2/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded', authorization },
		body: new URLSearchParams(fields).toString(),
	})
}

// Sign-in, consent, and the code back on the website's return address.
async function codeFor(clientId: string) {
	const person = await createPerson()
	const jar = new CookieJar()
	const { verifier, challenge } = pkce()
	const login = location(
		await getAuthorize({ clientId, redirectUri: REDIRECT_URI, challenge, scope: SCOPE }, jar),
	)
	const consentPage = new URL(await signInWithTwoFactor(person, jar, oauthQuery(login)))
	const consent = await postConsent(jar, oauthQuery(consentPage))
	expect(consent.status).toBe(200)
	const back = new URL(((await consent.json()) as { url: string }).url)
	expect(`${back.origin}${back.pathname}`).toBe(REDIRECT_URI)
	return { person, jar, verifier, code: back.searchParams.get('code') ?? '' }
}

describe('declared Application', () => {
	it('exchanges its code with its secret, and refuses a wrong or missing secret', async () => {
		const cookie = await managerCookie()
		const { clientId, clientSecret } = await declareWebsite(cookie)
		expect(clientSecret).toMatch(/^fcs_/)
		const { person, verifier, code } = await codeFor(clientId)
		const fields = {
			grant_type: 'authorization_code',
			code,
			redirect_uri: REDIRECT_URI,
			code_verifier: verifier,
		}

		const wrong = await postToken(basic(clientId, `${clientSecret}x`), fields)
		expect(wrong.status).toBe(401)
		const missing = await app.request('/api/auth/oauth2/token', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({ ...fields, client_id: clientId }).toString(),
		})
		expect(missing.status).toBeGreaterThanOrEqual(400)

		const granted = await postToken(basic(clientId, clientSecret), fields)
		expect(granted.status).toBe(200)
		const tokens = (await granted.json()) as { access_token: string; refresh_token: string }
		expect(await verifyApplicationAccessToken(tokens.access_token)).toMatchObject({
			userId: person.userId,
			clientId,
		})
	})

	it('once disabled: its tokens are refused, renewal and new authorization too', async () => {
		const cookie = await managerCookie()
		const { clientId, clientSecret } = await declareWebsite(cookie)
		const { jar, verifier, code } = await codeFor(clientId)
		const granted = await postToken(basic(clientId, clientSecret), {
			grant_type: 'authorization_code',
			code,
			redirect_uri: REDIRECT_URI,
			code_verifier: verifier,
		})
		const tokens = (await granted.json()) as { access_token: string; refresh_token: string }

		await trpc('instanceApplication.setDisabled', cookie, { clientId, disabled: true })

		expect(await verifyApplicationAccessToken(tokens.access_token)).toBeNull()
		const renewal = await postToken(basic(clientId, clientSecret), {
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
		})
		expect(renewal.status).toBe(401)
		const again = location(
			await getAuthorize({ clientId, redirectUri: REDIRECT_URI, scope: SCOPE }, jar),
		)
		expect(again.searchParams.get('error')).toBe('client_disabled')

		await trpc('instanceApplication.setDisabled', cookie, { clientId, disabled: false })
		expect(await verifyApplicationAccessToken(tokens.access_token)).not.toBeNull()
	})
})
