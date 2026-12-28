import { auth, db, eq, pool, sessions, users } from '@faufil/db'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import type { Session, User } from 'better-auth'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { app } from './index'
import { joinAccountRateLimited } from './join-account'

const createCaller = createCallerFactory(appRouter)

async function authedCtx(): Promise<Context> {
	const email = `join-acct-admin-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Join Acct Admin' },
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

// A valid Join Link an anonymous person could open (ACTEUR role, the onboarding
// default) — the App PC admin who owns the Operation created it.
async function setUpJoinLink() {
	const caller = createCaller(await authedCtx())
	const org = await caller.organization.create({
		name: 'Join Test Org',
		tag: `JN-${crypto.randomUUID()}`,
	})
	const operation = await caller.operation.create({
		name: 'Join Test Op',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	const link = await caller.operationJoinLink.create({
		operationId: operation.id,
		organizationId: org.id,
		role: 'ACTEUR',
	})
	return { caller, org, operation, link }
}

function post(body: unknown) {
	return app.request('/api/join-account/request', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	})
}

// Real magic-link emails go to the local maildev (like the shared
// integration suite's invitation emails); no send is mocked here.
describe('POST /api/join-account/request', () => {
	beforeEach(() => joinAccountRateLimited.reset())

	it('rejects an unknown Join Link (403), creating no account', async () => {
		const email = `newbie-${crypto.randomUUID()}@example.test`
		const res = await post({ joinLinkId: crypto.randomUUID(), email, name: 'Newbie' })
		expect(res.status).toBe(403)
		const [u] = await db.select().from(users).where(eq(users.email, email))
		expect(u).toBeUndefined()
	})

	it('rejects a malformed email (400)', async () => {
		const { link } = await setUpJoinLink()
		const res = await post({ joinLinkId: link.id, email: 'not-an-email', name: 'Newbie' })
		expect(res.status).toBe(400)
	})

	it('creates a passwordless account for a new email through a valid link', async () => {
		const { link } = await setUpJoinLink()
		const email = `newbie-${crypto.randomUUID()}@example.test`

		const res = await post({ joinLinkId: link.id, email, name: 'Field Newbie' })

		expect(res.status).toBe(200)
		expect(await res.json()).toEqual({ status: 'sent' })
		const [u] = await db.select().from(users).where(eq(users.email, email))
		expect(u?.name).toBe('Field Newbie')
	})

	it('reconnects an existing account without a duplicate (submitted name ignored)', async () => {
		const { link } = await setUpJoinLink()
		const email = `existing-${crypto.randomUUID()}@example.test`
		await auth.api.signUpEmail({
			body: { email, password: 'correct-horse-battery-staple', name: 'Original Name' },
		})

		const res = await post({ joinLinkId: link.id, email, name: 'Ignored New Name' })

		expect(res.status).toBe(200)
		const rows = await db.select().from(users).where(eq(users.email, email))
		expect(rows).toHaveLength(1)
		expect(rows[0]?.name).toBe('Original Name')
	})

	it('rejects a revoked Join Link (403), creating no account', async () => {
		const { caller, link } = await setUpJoinLink()
		await caller.operationJoinLink.revoke({ id: link.id })
		const email = `newbie-${crypto.randomUUID()}@example.test`

		const res = await post({ joinLinkId: link.id, email, name: 'Newbie' })

		expect(res.status).toBe(403)
		const [u] = await db.select().from(users).where(eq(users.email, email))
		expect(u).toBeUndefined()
	})

	it('rejects a closed Operation (403)', async () => {
		const { caller, operation, link } = await setUpJoinLink()
		await caller.operation.update({ id: operation.id, status: 'CLOSED' })
		const email = `newbie-${crypto.randomUUID()}@example.test`

		const res = await post({ joinLinkId: link.id, email, name: 'Newbie' })

		expect(res.status).toBe(403)
	})
})

afterAll(async () => {
	await pool.end()
})
