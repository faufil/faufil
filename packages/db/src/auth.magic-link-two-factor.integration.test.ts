// A magic link for an account with two-factor authentication opens no
// session until the code is entered (auth-magic-link-two-factor.ts). That hook copies
// what Better Auth's `twoFactor()` plugin does after a password: these tests run the
// real `auth` configuration end to end, so an upgrade that changes the plugin's
// challenge (verification identifiers, `two_factor` cookie, attempt counter) breaks
// here rather than in production.

import { createHmac } from 'node:crypto'

import { MAGIC_LINK_FIELD_CLIENT } from '@faufil/domain'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('./email', () => ({ sendEmail: vi.fn().mockResolvedValue(undefined) }))

import { auth } from './auth'
import { db, pool } from './db'
import { sendEmail } from './email'
import { sessions, users } from './schema'

const PASSWORD = 'correct-horse-battery-staple'
// FAUFIL_WEB_ORIGIN's default, a trusted origin for `callbackURL`.
const COMMAND_ORIGIN = 'http://localhost:5173'

// RFC 6238 with Better Auth's defaults (SHA-1, 6 digits, 30 s), so the test needs no
// TOTP library.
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

function totpCode(secret: string): string {
	const counter = Buffer.alloc(8)
	counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30)))
	const hmac = createHmac('sha1', base32Decode(secret)).update(counter).digest()
	const offset = (hmac[hmac.length - 1] ?? 0) & 0xf
	const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000
	return value.toString().padStart(6, '0')
}

// The cookies a browser would keep from a response: expired ones (max-age=0) dropped.
function cookieHeader(response: Response): string {
	return response.headers
		.getSetCookie()
		.filter((cookie) => !/max-age=0/i.test(cookie))
		.map((cookie) => cookie.split(';')[0])
		.join('; ')
}

function sessionCookies(response: Response): string[] {
	return response.headers
		.getSetCookie()
		.filter((cookie) => cookie.includes('session_token=') && !/max-age=0/i.test(cookie))
}

async function sessionCount(userId: string): Promise<number> {
	const rows = await db.select().from(sessions).where(eq(sessions.userId, userId))
	return rows.length
}

type Account = { userId: string; email: string; totpSecret: string | null; backupCodes: string[] }

async function createAccount({ twoFactor }: { twoFactor: boolean }): Promise<Account> {
	const email = `magic-link-2fa-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: PASSWORD, name: 'Magic Link 2FA Test User' },
	})
	const userId = signUp.user.id
	// A real account has proven its mailbox; otherwise the magic link would first
	// revoke its password (`revokeUnprovenAccountAccess`), which is not under test.
	await db.update(users).set({ emailVerified: true }).where(eq(users.id, userId))
	if (!twoFactor) return { userId, email, totpSecret: null, backupCodes: [] }

	const headers = new Headers({ authorization: `Bearer ${signUp.token}` })
	const enabled = await auth.api.enableTwoFactor({
		body: { password: PASSWORD, method: 'totp' },
		headers,
	})
	if (enabled.method !== 'totp') throw new Error('expected a TOTP setup')
	const totpSecret = new URL(enabled.totpURI).searchParams.get('secret') ?? ''
	await auth.api.verifyTOTP({ body: { code: totpCode(totpSecret) }, headers })
	const [row] = await db.select().from(users).where(eq(users.id, userId))
	expect(row?.twoFactorEnabled).toBe(true)
	// Signing up and enabling 2FA left sessions behind; the assertions count from zero.
	await db.delete(sessions).where(eq(sessions.userId, userId))
	return { userId, email, totpSecret, backupCodes: enabled.backupCodes }
}

async function requestMagicLinkToken(email: string, client: 'field' | 'command'): Promise<string> {
	vi.mocked(sendEmail).mockClear()
	await auth.api.signInMagicLink({
		body:
			client === 'field'
				? { email, metadata: { client: MAGIC_LINK_FIELD_CLIENT } }
				: { email, callbackURL: COMMAND_ORIGIN },
		headers: new Headers(),
	})
	const html = vi.mocked(sendEmail).mock.calls[0]?.[0]?.html ?? ''
	const match = html.match(/[?&]token=([^"&\s]+)/)
	expect(match).not.toBeNull()
	return decodeURIComponent(match?.[1] ?? '')
}

function verifyMagicLink(token: string, callbackURL?: string): Promise<Response> {
	return auth.api.magicLinkVerify({
		query: callbackURL ? { token, callbackURL } : { token },
		headers: new Headers(),
		asResponse: true,
	})
}

function verifyTotp(code: string, cookie: string): Promise<Response> {
	return auth.api.verifyTOTP({
		body: { code },
		headers: new Headers({ cookie }),
		asResponse: true,
	})
}

describe('a magic link for an account with two-factor authentication', () => {
	it('without callbackURL (App Terrain): asks for the code, no token, no session', async () => {
		const account = await createAccount({ twoFactor: true })
		const token = await requestMagicLinkToken(account.email, 'field')

		const response = await verifyMagicLink(token)

		expect(response.status).toBe(200)
		expect(await response.json()).toEqual({ twoFactorRedirect: true, twoFactorMethods: ['totp'] })
		expect(response.headers.get('set-auth-token')).toBeNull()
		expect(sessionCookies(response)).toEqual([])
		expect(cookieHeader(response)).toContain('two_factor=')
		expect(await sessionCount(account.userId)).toBe(0)
	})

	it('with callbackURL (App Coordination): redirects to the code step, no session', async () => {
		const account = await createAccount({ twoFactor: true })
		const token = await requestMagicLinkToken(account.email, 'command')

		const response = await verifyMagicLink(token, `${COMMAND_ORIGIN}/operations`)

		expect(response.status).toBe(302)
		expect(response.headers.get('location')).toBe(`${COMMAND_ORIGIN}/login?twoFactor=1`)
		expect(response.headers.get('set-auth-token')).toBeNull()
		expect(sessionCookies(response)).toEqual([])
		expect(cookieHeader(response)).toContain('two_factor=')
		expect(await sessionCount(account.userId)).toBe(0)
	})

	it('the right code then opens the session', async () => {
		const account = await createAccount({ twoFactor: true })
		const challenge = await verifyMagicLink(await requestMagicLinkToken(account.email, 'field'))

		const response = await verifyTotp(totpCode(account.totpSecret ?? ''), cookieHeader(challenge))

		expect(response.status).toBe(200)
		const body = (await response.json()) as { token: string; user: { id: string } }
		expect(body.user.id).toBe(account.userId)
		expect(response.headers.get('set-auth-token')).toBeTruthy()
		expect(await sessionCount(account.userId)).toBe(1)
	})

	it('a backup code also opens the session, after a link with callbackURL', async () => {
		const account = await createAccount({ twoFactor: true })
		const token = await requestMagicLinkToken(account.email, 'command')
		const challenge = await verifyMagicLink(token, COMMAND_ORIGIN)
		expect(await sessionCount(account.userId)).toBe(0)

		const response = await auth.api.verifyBackupCode({
			body: { code: account.backupCodes[0] ?? '' },
			headers: new Headers({ cookie: cookieHeader(challenge) }),
			asResponse: true,
		})

		expect(response.status).toBe(200)
		expect(await sessionCount(account.userId)).toBe(1)
	})

	it('a wrong code is refused, and after five the right one is too', async () => {
		const account = await createAccount({ twoFactor: true })
		const challenge = await verifyMagicLink(await requestMagicLinkToken(account.email, 'field'))
		const cookie = cookieHeader(challenge)
		const right = totpCode(account.totpSecret ?? '')
		const wrong = right === '000000' ? '111111' : '000000'

		for (let attempt = 0; attempt < 5; attempt++) {
			const refused = await verifyTotp(wrong, cookie)
			expect(refused.status).toBe(401)
		}
		const blocked = await verifyTotp(right, cookie)

		expect(blocked.ok).toBe(false)
		expect(await sessionCount(account.userId)).toBe(0)
	})

	it('the magic link stays single-use', async () => {
		const account = await createAccount({ twoFactor: true })
		const token = await requestMagicLinkToken(account.email, 'command')
		await verifyMagicLink(token, COMMAND_ORIGIN)

		const second = await verifyMagicLink(token, COMMAND_ORIGIN)

		expect(second.status).toBe(302)
		expect(second.headers.get('location')).toContain('error=INVALID_TOKEN')
		expect(cookieHeader(second)).not.toContain('two_factor=')
		expect(await sessionCount(account.userId)).toBe(0)
	})
})

describe('a magic link for an account without two-factor authentication', () => {
	it('without callbackURL: still returns the session and its bearer token', async () => {
		const account = await createAccount({ twoFactor: false })
		await db.delete(sessions).where(eq(sessions.userId, account.userId))
		const token = await requestMagicLinkToken(account.email, 'field')

		const response = await verifyMagicLink(token)

		expect(response.status).toBe(200)
		const body = (await response.json()) as { token: string; user: { id: string } }
		expect(body.user.id).toBe(account.userId)
		expect(response.headers.get('set-auth-token')).toBeTruthy()
		expect(cookieHeader(response)).not.toContain('two_factor=')
		expect(await sessionCount(account.userId)).toBe(1)
	})

	it('with callbackURL: still redirects there with the session cookie', async () => {
		const account = await createAccount({ twoFactor: false })
		await db.delete(sessions).where(eq(sessions.userId, account.userId))
		const token = await requestMagicLinkToken(account.email, 'command')

		const response = await verifyMagicLink(token, `${COMMAND_ORIGIN}/operations`)

		expect(response.status).toBe(302)
		expect(response.headers.get('location')).toBe(`${COMMAND_ORIGIN}/operations`)
		expect(sessionCookies(response)).toHaveLength(1)
		expect(await sessionCount(account.userId)).toBe(1)
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
