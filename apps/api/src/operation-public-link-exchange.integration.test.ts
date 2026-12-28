// Real HTTP round trip for the pre-authentication exchange: a
// visitor's presented secret must turn into a Better Auth session cookie
// usable by a subsequent authenticated tRPC call, and every rejection path
// (unknown/mismatched/revoked secret, closed Operation, rate limit) must
// behave exactly as the router-level tests already assert for the underlying
// state — this file only exercises the one thing that can't be tested from
// `packages/shared` alone: the real `app.request` path.
import {
	auth,
	db,
	eq,
	operationMembers,
	operationPublicLinks,
	pool,
	sessions,
	users,
} from '@faufil/db'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import type { Session, User } from 'better-auth'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { app } from './index'
import {
	publicLinkExchangeRateLimited,
	publicLinkExchangeRouteRateLimited,
} from './operation-public-link-exchange'

const createCaller = createCallerFactory(appRouter)

async function authedCtx(): Promise<Context> {
	const email = `public-link-exchange-admin-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Public Link Exchange Admin' },
	})
	const [session] = await db.select().from(sessions).where(eq(sessions.userId, signUp.user.id))
	if (!session) throw new Error('no session row created by signUpEmail')
	return {
		session: {
			session: session as unknown as Session,
			user: signUp.user as unknown as User,
		},
	}
}

async function setUpPublicLink() {
	const caller = createCaller(await authedCtx())
	const org = await caller.organization.create({
		name: 'Public Link Exchange Org',
		tag: `PLX-${crypto.randomUUID()}`,
	})
	const operation = await caller.operation.create({
		name: 'Public Link Exchange Op',
		owningOrganizationId: org.id,
		type: 'TRAINING',
	})
	const link = await caller.operationPublicLink.create({
		operationId: operation.id,
		label: 'Exchange Test Prospect',
	})
	if (!link.secret) throw new Error('expected a plaintext secret on a TRAINING link')
	return { caller, org, operation, link, secret: link.secret }
}

function post(body: unknown, headers: Record<string, string> = {}) {
	return app.request('/api/operation-public-link/exchange', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...headers },
		body: JSON.stringify(body),
	})
}

describe('POST /api/operation-public-link/exchange', () => {
	beforeEach(() => {
		publicLinkExchangeRateLimited.reset()
		publicLinkExchangeRouteRateLimited.reset()
	})

	it('rejects an unknown secret (403 INVALID_LINK)', async () => {
		const res = await post({ operationId: crypto.randomUUID(), secret: 'nonsense' })
		expect(res.status).toBe(403)
		expect(await res.json()).toEqual({ error: 'INVALID_LINK' })
	})

	it('rejects a valid secret presented with the wrong operationId (403 INVALID_LINK)', async () => {
		const { secret } = await setUpPublicLink()
		const res = await post({ operationId: crypto.randomUUID(), secret })
		expect(res.status).toBe(403)
		expect(await res.json()).toEqual({ error: 'INVALID_LINK' })
	})

	it('rejects a revoked link (403 INVALID_LINK)', async () => {
		const { caller, operation, link, secret } = await setUpPublicLink()
		await caller.operationPublicLink.revoke({ id: link.id })

		const res = await post({ operationId: operation.id, secret })
		expect(res.status).toBe(403)
		expect(await res.json()).toEqual({ error: 'INVALID_LINK' })
	})

	it('rejects once the Operation transitions to CLOSED, with no revoke needed', async () => {
		const { caller, operation, secret } = await setUpPublicLink()
		await caller.operation.update({ id: operation.id, status: 'CLOSED' })

		const res = await post({ operationId: operation.id, secret })
		expect(res.status).toBe(403)
		expect(await res.json()).toEqual({ error: 'OPERATION_CLOSED' })
	})

	it('exchanges a valid secret for a session cookie usable by an authenticated tRPC call, and bumps telemetry', async () => {
		const { operation, link, secret } = await setUpPublicLink()

		const res = await post({ operationId: operation.id, secret })
		expect(res.status).toBe(200)
		expect(await res.json()).toEqual({ status: 'ok' })

		const setCookie = res.headers.get('set-cookie')
		expect(setCookie).toBeTruthy()
		const cookie = (setCookie as string).split(';')[0] as string

		// The cookie the exchange minted authenticates a normal tRPC request —
		// "usable by both a tRPC request and an SSE subscription" is satisfied by
		// it being a cookie (not a bearer-only token): both httpBatchStreamLink
		// and httpSubscriptionLink/EventSource send cookies automatically, only
		// the latter cannot carry a custom Authorization header.
		// That's the whole reason this mints a cookie session
		// instead of a bearer token. Standing up a real EventSource is out of
		// scope for this test.
		const authedRes = await app.request('/trpc/session.listMine', { headers: { cookie } })
		expect(authedRes.status).toBe(200)

		const [row] = await db
			.select()
			.from(operationPublicLinks)
			.where(eq(operationPublicLinks.id, link.id))
		expect(row?.viewCount).toBe(1)
		expect(row?.lastViewedAt).not.toBeNull()

		// The session belongs to the link's own service account, not the Admin's.
		const [serviceUser] = await db.select().from(users).where(eq(users.id, link.serviceUserId))
		expect(serviceUser?.email).toContain(link.id)
	})

	// The exchange must never replace the session of someone already signed in.
	describe('with an existing session', () => {
		async function signIn() {
			const response = await auth.api.signUpEmail({
				body: {
					email: `public-link-visitor-${crypto.randomUUID()}@example.test`,
					password: 'correct-horse-battery-staple',
					name: 'Signed-in Visitor',
				},
				asResponse: true,
			})
			const cookie = (response.headers.get('set-cookie') as string).split(';')[0] as string
			const session = await auth.api.getSession({ headers: new Headers({ cookie }) })
			return { cookie, userId: session?.user.id as string }
		}

		async function viewCount(linkId: string) {
			const [row] = await db
				.select()
				.from(operationPublicLinks)
				.where(eq(operationPublicLinks.id, linkId))
			return row?.viewCount
		}

		it('keeps the session of a member of the Operation, without counting a view', async () => {
			const { operation, link, secret } = await setUpPublicLink()
			const { cookie, userId } = await signIn()
			await db
				.insert(operationMembers)
				.values({ id: crypto.randomUUID(), operationId: operation.id, userId, role: 'ADMIN' })

			const res = await post({ operationId: operation.id, secret }, { cookie })

			expect(res.status).toBe(200)
			expect(res.headers.get('set-cookie')).toBeNull()
			expect(await viewCount(link.id)).toBe(0)
		})

		it('refuses a signed-in non-member (409 SIGNED_IN) instead of replacing their session', async () => {
			const { operation, link, secret } = await setUpPublicLink()
			const { cookie } = await signIn()

			const res = await post({ operationId: operation.id, secret }, { cookie })

			expect(res.status).toBe(409)
			expect(await res.json()).toEqual({ error: 'SIGNED_IN' })
			expect(res.headers.get('set-cookie')).toBeNull()
			expect(await viewCount(link.id)).toBe(0)
		})

		it('replaces the session left by another public link', async () => {
			const first = await setUpPublicLink()
			const second = await setUpPublicLink()
			const firstRes = await post({ operationId: first.operation.id, secret: first.secret })
			const cookie = (firstRes.headers.get('set-cookie') as string).split(';')[0] as string

			const res = await post(
				{ operationId: second.operation.id, secret: second.secret },
				{ cookie },
			)

			expect(res.status).toBe(200)
			expect(res.headers.get('set-cookie')).toBeTruthy()
			expect(await viewCount(second.link.id)).toBe(1)
		})
	})

	it('rate-limits exchanges per link id (60/hour)', async () => {
		const { operation, secret, link } = await setUpPublicLink()
		// Exhaust the limiter for this link id directly — equivalent to 60 prior
		// successful exchanges, without 60 real HTTP round trips.
		for (let i = 0; i < 60; i++) publicLinkExchangeRateLimited(link.id)

		const res = await post({ operationId: operation.id, secret })
		expect(res.status).toBe(429)
		expect(await res.json()).toEqual({ error: 'RATE_LIMITED' })
	})

	it('rate-limits guessing traffic per source IP (20/min) before any secret lookup', async () => {
		const ip = `203.0.113.${crypto.randomUUID().slice(0, 2)}`
		// Exhaust the route-level limiter for this IP directly — equivalent to 20
		// prior requests (valid or not), without 20 real HTTP round trips.
		for (let i = 0; i < 20; i++) publicLinkExchangeRouteRateLimited(ip)

		// A garbage secret that never resolves to a row still gets rate-limited:
		// the per-link limiter can't engage here (there's no link id to key on),
		// so only the route-level, per-IP limiter stands between this and an
		// unbounded DB lookup.
		const res = await post(
			{ operationId: crypto.randomUUID(), secret: 'nonsense' },
			{ 'x-forwarded-for': ip },
		)
		expect(res.status).toBe(429)
		expect(await res.json()).toEqual({ error: 'RATE_LIMITED' })
	})
})

afterAll(async () => {
	await pool.end()
})
