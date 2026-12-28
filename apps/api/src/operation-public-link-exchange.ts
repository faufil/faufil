// The pre-authentication exchange behind a public demo-Operation
// link: a visitor's page (not built by this ticket) reads the secret
// from the URL *fragment* (never sent to any server) and POSTs it here in the
// JSON body, alongside the Operation id it's shown for. On success this mints
// a normal Better Auth session for the link's service account and forwards
// its `set-cookie` — usable both by a subsequent tRPC request (cookie) and an
// `EventSource` subscription, which cannot carry a
// custom `Authorization` header, so a bearer token would not do. Modeled
// closely on apps/api/src/join-account.ts.

import { createHash } from 'node:crypto'

import { db, eq, operationPublicLinks, operations, sql, users } from '@faufil/db'
import { Hono } from 'hono'

import { createRateLimiter } from '@faufil/shared'
import { clientIp } from './client-ip'
import { existingSessionAccess } from './public-link-existing-session'
import { mintServiceAccountSession } from './service-account-session'

// Same hash as packages/shared/src/operation-public-link-secret.ts's
// hashPublicLinkSecret — duplicated rather than imported so `apps/api` never
// depends on `packages/shared`'s router-facing internals for a one-line
// primitive.
function hashSecret(secret: string): string {
	return createHash('sha256').update(secret).digest('hex')
}

// Per link id (the found row's, not attacker-controlled input), not per IP —
// same "confidential id is the right key" reasoning as
// join-account.ts's own joinAccountRateLimited. A visitor lands on the demo
// page and exchanges once per visit; 60/hour comfortably covers reloads,
// several tabs, and retries on a flaky connection while still bounding a
// scripted loop against a leaked/scraped link.
const EXCHANGE_WINDOW_MS = 60 * 60 * 1000
const EXCHANGE_MAX = 60
export const publicLinkExchangeRateLimited = createRateLimiter({
	windowMs: EXCHANGE_WINDOW_MS,
	max: EXCHANGE_MAX,
})

// Per IP, ahead of the `secretHash` lookup above — the per-link limiter alone
// never engages for a caller submitting unknown/garbage secrets (there's no
// `link.id` to key on until one is found), leaving the DB lookup itself
// unbounded against a scripted guessing loop. Same "per IP for an
// unauthenticated public route" precedent as waitlist.ts's own `rateLimited`.
// Wider window/cap than the per-link one: this bounds total guessing traffic
// from one source across every link, not reload/retry behavior on one link.
const EXCHANGE_ROUTE_WINDOW_MS = 60 * 1000
const EXCHANGE_ROUTE_MAX = 20
export const publicLinkExchangeRouteRateLimited = createRateLimiter({
	windowMs: EXCHANGE_ROUTE_WINDOW_MS,
	max: EXCHANGE_ROUTE_MAX,
})

export const operationPublicLinkExchange = new Hono()

type ExchangeRequest = { operationId: string; secret: string }

function readExchangeRequest(body: Record<string, unknown> | null): ExchangeRequest | null {
	const operationId = typeof body?.operationId === 'string' ? body.operationId : ''
	const secret = typeof body?.secret === 'string' ? body.secret : ''
	return operationId && secret ? { operationId, secret } : null
}

// The presented secret IS the lookup key — `secretHash` is unique, so this
// resolves the row without ever knowing its id first (same "confidential
// value is the sole authorization" precedent as operationJoinLink.get /
// join-account.ts's own use of the join link id). `operationId` is then
// checked against the row it actually found, not used to find it.
async function findActiveLink({ operationId, secret }: ExchangeRequest) {
	const [link] = await db
		.select()
		.from(operationPublicLinks)
		.where(eq(operationPublicLinks.secretHash, hashSecret(secret)))
	if (!link || link.revokedAt || link.operationId !== operationId) return null
	return link
}

operationPublicLinkExchange.post('/exchange', async (c) => {
	if (!publicLinkExchangeRouteRateLimited(clientIp(c))) {
		return c.json({ error: 'RATE_LIMITED' }, 429)
	}

	const request = readExchangeRequest(await c.req.json().catch(() => null))
	if (!request) return c.json({ error: 'INVALID_LINK' }, 403)

	const link = await findActiveLink(request)
	if (!link) return c.json({ error: 'INVALID_LINK' }, 403)

	if (!publicLinkExchangeRateLimited(link.id)) {
		return c.json({ error: 'RATE_LIMITED' }, 429)
	}

	const [operation] = await db.select().from(operations).where(eq(operations.id, link.operationId))
	if (!operation || operation.status === 'CLOSED') {
		return c.json({ error: 'OPERATION_CLOSED' }, 403)
	}

	// Never replace the cookie of someone already signed in (an operator
	// checking the link before sending it). A member reads the Operation with their
	// own account, and no view is counted.
	const access = await existingSessionAccess(c.req.raw.headers, operation.id)
	if (access === 'member') return c.json({ status: 'ok' })
	if (access === 'non-member') return c.json({ error: 'SIGNED_IN' }, 409)

	await db
		.update(operationPublicLinks)
		.set({ viewCount: sql`${operationPublicLinks.viewCount} + 1`, lastViewedAt: new Date() })
		.where(eq(operationPublicLinks.id, link.id))

	const [serviceUser] = await db.select().from(users).where(eq(users.id, link.serviceUserId))
	if (!serviceUser) return c.json({ error: 'INVALID_LINK' }, 403)

	const session = await mintServiceAccountSession(serviceUser.email)
	if (!session) return c.json({ error: 'EXCHANGE_FAILED' }, 500)
	if (session.setCookie) c.header('set-cookie', session.setCookie)
	return c.json({ status: 'ok' })
})
