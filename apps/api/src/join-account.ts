// The one self-serve account-creation path: passwordless (magic
// link), and only for someone holding a valid Operation Join Link. The general
// magic-link signup is closed (packages/db/src/auth.ts `disableSignUp: true`); a
// brand-new account's row is created here, server-side, before the link is sent.
// A plain Hono route (not tRPC) — pre-auth, needs `auth.api` + the per-process
// rate limiter, same rationale as waitlist.ts.

import { randomBytes } from 'node:crypto'

import { auth, db, eq, operationJoinLinks, operations, users } from '@faufil/db'
import { MAGIC_LINK_FIELD_CLIENT } from '@faufil/domain'
import { Hono } from 'hono'

import { createRateLimiter } from '@faufil/shared'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Caps *account creations* through a single Join Link. Per link id (the attacker
// controls the email, not the confidential link id they were handed); manual
// revocation stays the real off-switch (no fixed expiry), this only
// limits burst abuse. An existing account reconnecting never counts — no creation.
const CREATE_WINDOW_MS = 60 * 60 * 1000
const CREATE_MAX = 20
export const joinAccountRateLimited = createRateLimiter({
	windowMs: CREATE_WINDOW_MS,
	max: CREATE_MAX,
})

export const joinAccount = new Hono()

joinAccount.post('/request', async (c) => {
	const body = await c.req.json().catch(() => null)
	const joinLinkId = typeof body?.joinLinkId === 'string' ? body.joinLinkId : ''
	const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
	const name = typeof body?.name === 'string' ? body.name.trim() : ''

	if (!EMAIL_PATTERN.test(email)) return c.json({ error: 'INVALID_EMAIL' }, 400)

	// The join link id IS the authorization — same "confidential id" precedent as
	// operationJoinLink.get. Revoked link or a closed Operation → no account path.
	const [link] = await db
		.select()
		.from(operationJoinLinks)
		.where(eq(operationJoinLinks.id, joinLinkId))
	if (!link || link.revokedAt) return c.json({ error: 'INVALID_JOIN_LINK' }, 403)
	const [operation] = await db.select().from(operations).where(eq(operations.id, link.operationId))
	if (!operation || operation.status === 'CLOSED') return c.json({ error: 'OPERATION_CLOSED' }, 403)

	const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email))

	if (!existing) {
		if (!name) return c.json({ error: 'NAME_REQUIRED' }, 400)
		if (!joinAccountRateLimited(joinLinkId)) return c.json({ error: 'RATE_LIMITED' }, 429)
		// Throwaway password (same pattern as provision-org.ts): the account is
		// passwordless in practice — the User only ever signs in via the magic link.
		await auth.api.signUpEmail({
			body: { email, password: randomBytes(32).toString('base64url'), name },
		})
	}

	// Send the App Terrain magic link. For a brand-new account the row now exists,
	// so `disableSignUp` no longer blocks it; for an existing account this simply
	// reconnects it (the submitted name is ignored — no second parcours). Always the
	// same "check your emails" success, so this never leaks whether the email is known.
	await auth.api.signInMagicLink({
		body: { email, metadata: { client: MAGIC_LINK_FIELD_CLIENT } },
		headers: new Headers(),
	})

	return c.json({ status: 'sent' })
})
