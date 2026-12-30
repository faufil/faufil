// What an Application and a browser do in the OAuth flow, over the real HTTP
// surface (`app.request`). Shared by application-oauth*.integration.test.ts.
import { createHash, createHmac, randomBytes } from 'node:crypto'

import { auth, db, eq, sessions, users } from '@faufil/db'
import { QGIS_APPLICATION_CLIENT_ID } from '@faufil/domain'
import { expect } from 'vitest'

import { app } from './index'

export const PASSWORD = 'correct-horse-battery-staple'
export const CLIENT_ID = QGIS_APPLICATION_CLIENT_ID
export const ALL_SCOPES =
	'operations:read layers:read layers:write positions:read places:read offline_access'
// FAUFIL_WEB_ORIGIN's default: the App Coordination's login and consent pages.
export const COORDINATION_ORIGIN = 'http://localhost:5173'

// RFC 6238 with Better Auth's defaults (SHA-1, 6 digits, 30 s).
function base32Decode(input: string): Buffer {
	const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
	let bits = ''
	for (const char of input.replace(/=+$/, '').toUpperCase()) {
		bits += alphabet.indexOf(char).toString(2).padStart(5, '0')
	}
	const bytes: number[] = []
	for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2))
	return Buffer.from(bytes)
}

export function totpCode(secret: string): string {
	const counter = Buffer.alloc(8)
	counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30)))
	const hmac = createHmac('sha1', base32Decode(secret)).update(counter).digest()
	const offset = (hmac[hmac.length - 1] ?? 0) & 0xf
	const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000
	return value.toString().padStart(6, '0')
}

export type Person = { userId: string; email: string; totpSecret: string }

// A person with a password and two-factor authentication, signed out.
export async function createPerson(): Promise<Person> {
	const email = `application-oauth-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: PASSWORD, name: 'Application OAuth Test' },
	})
	const userId = signUp.user.id
	await db.update(users).set({ emailVerified: true }).where(eq(users.id, userId))
	const headers = new Headers({ authorization: `Bearer ${signUp.token}` })
	const enabled = await auth.api.enableTwoFactor({
		body: { password: PASSWORD, method: 'totp' },
		headers,
	})
	if (enabled.method !== 'totp') throw new Error('expected a TOTP setup')
	const totpSecret = new URL(enabled.totpURI).searchParams.get('secret') ?? ''
	await auth.api.verifyTOTP({ body: { code: totpCode(totpSecret) }, headers })
	await db.delete(sessions).where(eq(sessions.userId, userId))
	return { userId, email, totpSecret }
}

// A browser's cookie jar: later cookies replace earlier ones of the same name.
export class CookieJar {
	private cookies = new Map<string, string>()
	store(response: Response): void {
		for (const cookie of response.headers.getSetCookie()) {
			const [pair = ''] = cookie.split(';')
			const [name = '', ...rest] = pair.split('=')
			if (/max-age=0/i.test(cookie)) this.cookies.delete(name)
			else this.cookies.set(name, rest.join('='))
		}
	}
	header(): string {
		return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ')
	}
}

export function pkce(): { verifier: string; challenge: string } {
	const verifier = randomBytes(32).toString('base64url')
	const challenge = createHash('sha256').update(verifier).digest('base64url')
	return { verifier, challenge }
}

// A free port each time, as the QGIS plugin picks one (RFC 8252 §7.3).
export function loopbackRedirect(): string {
	return `http://127.0.0.1:${20000 + Math.floor(Math.random() * 40000)}/callback`
}

export type AuthorizeParams = {
	redirectUri: string
	scope?: string
	challenge?: string | null
	state?: string
	prompt?: string
	clientId?: string
}

export function authorizeUrl(params: AuthorizeParams): string {
	const query = new URLSearchParams({
		response_type: 'code',
		client_id: params.clientId ?? CLIENT_ID,
		redirect_uri: params.redirectUri,
		scope: params.scope ?? ALL_SCOPES,
		state: params.state ?? 'state-1',
	})
	if (params.challenge !== null) {
		query.set('code_challenge', params.challenge ?? pkce().challenge)
		query.set('code_challenge_method', 'S256')
	}
	if (params.prompt) query.set('prompt', params.prompt)
	return `/api/auth/oauth2/authorize?${query}`
}

export async function getAuthorize(params: AuthorizeParams, jar?: CookieJar): Promise<Response> {
	const response = await app.request(authorizeUrl(params), {
		headers: jar ? { cookie: jar.header() } : {},
	})
	jar?.store(response)
	return response
}

export function location(response: Response): URL {
	const value = response.headers.get('location')
	if (!value) throw new Error(`expected a redirect, got ${response.status}`)
	return new URL(value)
}

async function postJson(path: string, body: unknown, jar: CookieJar): Promise<Response> {
	const response = await app.request(path, {
		method: 'POST',
		headers: { 'content-type': 'application/json', cookie: jar.header() },
		body: JSON.stringify(body),
	})
	jar.store(response)
	return response
}

// The signed query the authorization server put on a login or consent page's URL.
export function oauthQuery(page: URL): string {
	return page.search.slice(1)
}

// Password, then the code: what the login page sends, carrying the signed query.
// Returns where the browser goes next.
export async function signInWithTwoFactor(
	person: Person,
	jar: CookieJar,
	query: string,
): Promise<string> {
	const signIn = await postJson(
		'/api/auth/sign-in/email',
		{ email: person.email, password: PASSWORD, oauth_query: query },
		jar,
	)
	expect(signIn.status).toBe(200)
	expect(await signIn.json()).toMatchObject({ twoFactorRedirect: true })
	const verify = await postJson(
		'/api/auth/two-factor/verify-totp',
		{ code: totpCode(person.totpSecret), oauth_query: query },
		jar,
	)
	expect(verify.status).toBe(200)
	const body = (await verify.json()) as { url?: string }
	if (!body.url) throw new Error('expected the authorization to continue after the code')
	return body.url
}

export async function postConsent(jar: CookieJar, query: string, accept = true): Promise<Response> {
	return postJson('/api/auth/oauth2/consent', { accept, oauth_query: query }, jar)
}

export async function postToken(fields: Record<string, string>): Promise<Response> {
	return app.request('/api/auth/oauth2/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ client_id: CLIENT_ID, ...fields }).toString(),
	})
}

export type Tokens = { access_token: string; refresh_token: string; scope: string }

export async function exchangeCode(code: string, redirectUri: string, verifier: string) {
	return postToken({
		grant_type: 'authorization_code',
		code,
		redirect_uri: redirectUri,
		code_verifier: verifier,
	})
}

export async function refresh(refreshToken: string): Promise<Response> {
	return postToken({ grant_type: 'refresh_token', refresh_token: refreshToken })
}

// The whole flow, from a signed-out browser to the Application holding its tokens.
export async function authorizeApplication(person: Person, scope?: string) {
	const jar = new CookieJar()
	const redirectUri = loopbackRedirect()
	const { verifier, challenge } = pkce()
	const login = location(await getAuthorize({ redirectUri, challenge, scope }, jar))
	const consentPage = new URL(await signInWithTwoFactor(person, jar, oauthQuery(login)))
	const consent = await postConsent(jar, oauthQuery(consentPage))
	expect(consent.status).toBe(200)
	const back = new URL(((await consent.json()) as { url: string }).url)
	const code = back.searchParams.get('code') ?? ''
	const tokenResponse = await exchangeCode(code, redirectUri, verifier)
	expect(tokenResponse.status).toBe(200)
	const tokens = (await tokenResponse.json()) as Tokens
	return { jar, redirectUri, tokens }
}
