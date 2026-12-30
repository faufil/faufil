// Instance API keys, end to end over the real HTTP surface: a signed-in Instance
// Manager creates a key through the tRPC router, then a machine caller uses it through
// `x-api-key`. Covers the closed permission list, revocation, last use and the register.
import {
	apiKeys,
	auth,
	createUserApiKey,
	db,
	eq,
	instanceAuditLog,
	instanceManagers,
	pool,
	verifyUserApiKey,
} from '@faufil/db'
import { permissionToStatement } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from './index'
import { waitForAuditEntries } from './wait-for-audit-entries'

const PASSWORD = 'correct-horse-battery-staple'

afterAll(async () => {
	await pool.end()
})

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function keyOutcome(key: string): Promise<'ok' | 'limited' | 'invalid'> {
	const result = await verifyUserApiKey(key)
	if (!result) return 'invalid'
	return 'rateLimited' in result ? 'limited' : 'ok'
}

async function signUp(): Promise<{ userId: string; email: string }> {
	const email = `api-key-${crypto.randomUUID()}@example.test`
	const result = await auth.api.signUpEmail({
		body: { email, password: PASSWORD, name: 'Key Test' },
	})
	return { userId: result.user.id, email }
}

async function cookieFor(email: string): Promise<string> {
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ email, password: PASSWORD }),
	})
	expect(res.status).toBe(200)
	return res.headers
		.getSetCookie()
		.map((cookie) => cookie.split(';')[0])
		.join('; ')
}

async function instanceManagerCookie() {
	const user = await signUp()
	await db.insert(instanceManagers).values({ userId: user.userId })
	return { ...user, cookie: await cookieFor(user.email) }
}

async function trpc(
	path: string,
	headers: Record<string, string>,
	input?: unknown,
): Promise<{ status: number; body: { result: { data: unknown } } }> {
	const res = await app.request(`/trpc/${path}`, {
		method: input === undefined ? 'GET' : 'POST',
		headers: { 'content-type': 'application/json', ...headers },
		body: input === undefined ? undefined : JSON.stringify(input),
	})
	return { status: res.status, body: (await res.json()) as { result: { data: unknown } } }
}

describe('instance API keys', () => {
	it('creates a key once, lists it without its value, and revokes it', async () => {
		const manager = await instanceManagerCookie()
		const headers = { cookie: manager.cookie }

		const created = await trpc('instanceApiKey.create', headers, {
			name: 'faufil.org',
			permission: 'provisioningInvite:create:TRIAL',
		})
		expect(created.status).toBe(200)
		const key = created.body.result.data as { id: string; key: string; permissions: string[] }
		expect(key.key).toMatch(/^nvk_/)
		expect(key.permissions).toEqual(['provisioningInvite:create:TRIAL'])

		const listed = await trpc('instanceApiKey.list', headers)
		const row = (listed.body.result.data as Array<Record<string, unknown>>).find(
			(entry) => entry.id === key.id,
		)
		expect(row).toMatchObject({
			name: 'faufil.org',
			ownerEmail: manager.email,
			ownerName: 'Key Test',
			revoked: false,
		})
		expect(JSON.stringify(listed.body)).not.toContain(key.key)

		const revoked = await trpc('instanceApiKey.revoke', headers, { id: key.id })
		expect((revoked.body.result.data as { revoked: boolean }).revoked).toBe(true)

		// The clear key is useless once revoked.
		const afterRevoke = await trpc('organizationProvisioningInvite.list', { 'x-api-key': key.key })
		expect(afterRevoke.status).toBe(401)

		const actions = await db
			.select({ action: instanceAuditLog.action, origin: instanceAuditLog.metadata })
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.targetId, key.id))
		expect(actions.map((entry) => entry.action).sort()).toEqual([
			'instanceApiKey.created',
			'instanceApiKey.revoked',
		])
	})

	// A new instance key always expires and is throttled.
	it('gives a new key an expiry and an hourly limit, 365 days and 1000 by default', async () => {
		const manager = await instanceManagerCookie()
		const headers = { cookie: manager.cookie }
		const before = Date.now()

		const defaults = await trpc('instanceApiKey.create', headers, {
			name: 'defaults',
			permission: 'provisioningInvite:create:TRIAL',
		})
		const chosen = await trpc('instanceApiKey.create', headers, {
			name: 'chosen',
			permission: 'provisioningInvite:create:TRIAL',
			expiresInDays: 30,
			rateLimitPerHour: 50,
		})
		const day = 86_400_000
		for (const [response, days, perHour] of [
			[defaults, 365, 1000],
			[chosen, 30, 50],
		] as const) {
			const key = response.body.result.data as { expiresAt: string; rateLimitPerHour: number }
			const expiresAt = new Date(key.expiresAt).getTime()
			expect(expiresAt).toBeGreaterThanOrEqual(before + days * day - 1000)
			expect(expiresAt).toBeLessThanOrEqual(Date.now() + days * day + 1000)
			expect(key.rateLimitPerHour).toBe(perHour)
		}

		const tooLong = await trpc('instanceApiKey.create', headers, {
			name: 'too long',
			permission: 'provisioningInvite:create:TRIAL',
			expiresInDays: 366,
		})
		expect(tooLong.status).toBe(400)
	})

	it('answers 429 once a key used up its hourly limit', async () => {
		const manager = await instanceManagerCookie()
		const created = await trpc(
			'instanceApiKey.create',
			{ cookie: manager.cookie },
			{ name: 'throttled', permission: 'provisioningInvite:create:TRIAL', rateLimitPerHour: 2 },
		)
		const { key } = created.body.result.data as { key: string }
		const call = () =>
			trpc(
				'organizationProvisioningInvite.create',
				{ 'x-api-key': key },
				{ email: `t-${crypto.randomUUID()}@example.test`, tier: 'TRIAL', locale: 'en' },
			)

		expect((await call()).status).toBe(200)
		expect((await call()).status).toBe(200)
		expect((await call()).status).toBe(429)
	})

	// A review found the plugin's `rateLimit*` limiter counting from the last
	// request: a key called steadily under its limit was refused after a while. The quota
	// counts per window instead. Window of 1 s, 2 requests, one call every 600 ms (under the
	// limit): never refused. Five calls cross two refills; the old limiter refused the third.
	it('never refuses a key called steadily under its limit', { timeout: 15_000 }, async () => {
		const manager = await instanceManagerCookie()
		const { key } = await createUserApiKey({
			userId: manager.userId,
			name: 'steady',
			permissions: permissionToStatement('provisioningInvite:create:TRIAL'),
			limits: { expiresInDays: 1, requestsPerWindow: 2, windowSeconds: 1 },
		})
		const outcomes: string[] = []
		for (let i = 0; i < 5; i++) {
			if (i > 0) await sleep(600)
			outcomes.push(await keyOutcome(key))
		}
		expect(outcomes).toEqual(Array(5).fill('ok'))
	})

	it('refuses a burst over the limit, then accepts the key again in the next window', async () => {
		const manager = await instanceManagerCookie()
		const { key } = await createUserApiKey({
			userId: manager.userId,
			name: 'burst',
			permissions: permissionToStatement('provisioningInvite:create:TRIAL'),
			limits: { expiresInDays: 1, requestsPerWindow: 2, windowSeconds: 1 },
		})
		const outcome = () => keyOutcome(key)
		expect([await outcome(), await outcome(), await outcome()]).toEqual(['ok', 'ok', 'limited'])
		await sleep(1100)
		expect(await outcome()).toBe('ok')
	})

	it('refuses a key past its expiry', async () => {
		const manager = await instanceManagerCookie()
		const created = await trpc(
			'instanceApiKey.create',
			{ cookie: manager.cookie },
			{ name: 'expired', permission: 'provisioningInvite:create:TRIAL', expiresInDays: 1 },
		)
		const { id, key } = created.body.result.data as { id: string; key: string }
		await db
			.update(apiKeys)
			.set({ expiresAt: new Date(Date.now() - 1000) })
			.where(eq(apiKeys.id, id))

		const res = await trpc(
			'organizationProvisioningInvite.create',
			{ 'x-api-key': key },
			{ email: `e-${crypto.randomUUID()}@example.test`, tier: 'TRIAL', locale: 'en' },
		)
		expect(res.status).toBe(401)
	})

	it('keeps key management and the plugin routes away from non-managers and anonymous callers', async () => {
		const user = await signUp()
		const headers = { cookie: await cookieFor(user.email) }

		expect((await trpc('instanceApiKey.list', headers)).status).toBe(403)
		expect(
			(
				await trpc('instanceApiKey.create', headers, {
					name: 'nope',
					permission: 'provisioningInvite:create:TRIAL',
				})
			).status,
		).toBe(403)

		const direct = await app.request('/api/auth/api-key/create', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ name: 'self-service' }),
		})
		expect(direct.status).toBe(403)
	})

	it('lets a key issue an invitation for its permitted Tier only, and refuses everything else', async () => {
		const manager = await instanceManagerCookie()
		const { id, key } = await createUserApiKey({
			userId: manager.userId,
			name: 'fixture',
			permissions: permissionToStatement('provisioningInvite:create:TRIAL'),
			limits: null,
		})
		const headers = { 'x-api-key': key }

		const email = `invitee-${crypto.randomUUID()}@example.test`
		const ok = await trpc('organizationProvisioningInvite.create', headers, {
			email,
			tier: 'TRIAL',
			locale: 'en',
		})
		expect(ok.status).toBe(200)
		expect(ok.body.result.data).toMatchObject({ email, tier: 'TRIAL', status: 'pending' })

		const wrongTier = await trpc('organizationProvisioningInvite.create', headers, {
			email: `other-${crypto.randomUUID()}@example.test`,
			tier: 'PAID',
		})
		expect(wrongTier.status).toBe(403)

		// The owner is an Instance Manager, the key is not allowed to act as one.
		expect((await trpc('instanceAdmin.listManagers', headers)).status).toBe(403)
		expect((await trpc('organizationProvisioningInvite.list', headers)).status).toBe(403)
		expect((await trpc('instanceApiKey.list', headers)).status).toBe(403)

		const [stored] = await db.select().from(apiKeys).where(eq(apiKeys.id, id))
		expect(stored?.lastRequest).not.toBeNull()

		const entries = await waitForAuditEntries(manager.userId, 'apiKey.call.failed', 4)
		const created = entries.find(
			(entry) => entry.action === 'organizationProvisioningInvite.created',
		)
		expect(created?.metadata).toMatchObject({ origin: 'apiKey', apiKeyId: id })
		const failed = entries.filter((entry) => entry.action === 'apiKey.call.failed')
		expect(failed.length).toBeGreaterThanOrEqual(4)
		expect(
			failed.every((entry) => (entry.metadata as { origin: string }).origin === 'apiKey'),
		).toBe(true)
	})

	it('never turns a key into a Better Auth session', async () => {
		const manager = await instanceManagerCookie()
		const { key } = await createUserApiKey({
			userId: manager.userId,
			name: 'no-session',
			permissions: permissionToStatement('provisioningInvite:create:FREE'),
			limits: null,
		})
		const res = await app.request('/api/auth/get-session', { headers: { 'x-api-key': key } })
		expect(res.status).toBe(200)
		expect(await res.json()).toBeNull()
	})

	it('answers UNAUTHORIZED to an unknown key, and ignores a session cookie riding along', async () => {
		const manager = await instanceManagerCookie()

		const unknown = await trpc(
			'organizationProvisioningInvite.create',
			{
				'x-api-key': 'nvk_not-a-real-key',
			},
			{ email: `x-${crypto.randomUUID()}@example.test`, tier: 'FREE' },
		)
		expect(unknown.status).toBe(401)

		const withCookie = await trpc('instanceAdmin.listManagers', {
			cookie: manager.cookie,
			'x-api-key': 'nvk_not-a-real-key',
		})
		expect(withCookie.status).toBe(401)
	})

	it('stops honouring a key whose owner lost the Instance Manager role', async () => {
		const manager = await instanceManagerCookie()
		const { key } = await createUserApiKey({
			userId: manager.userId,
			name: 'demoted',
			permissions: permissionToStatement('provisioningInvite:create:FREE'),
			limits: null,
		})
		await db.delete(instanceManagers).where(eq(instanceManagers.userId, manager.userId))

		const res = await trpc(
			'organizationProvisioningInvite.create',
			{ 'x-api-key': key },
			{ email: `d-${crypto.randomUUID()}@example.test`, tier: 'FREE' },
		)
		expect(res.status).toBe(403)
	})
})
