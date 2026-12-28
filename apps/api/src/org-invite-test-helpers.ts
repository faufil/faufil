// Shared by the org-invite integration suites.
import { auth, db, eq, instanceManagers, sessions } from '@faufil/db'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import type { Session, User } from 'better-auth'

import { app } from './index'

export const createCaller = createCallerFactory(appRouter)

// Same shape as join-account.integration.test.ts's own authedCtx().
export async function instanceManagerCtx(): Promise<Context> {
	const email = `org-invite-im-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'IM' },
	})
	await db.insert(instanceManagers).values({ userId: signUp.user.id })
	const [session] = await db.select().from(sessions).where(eq(sessions.userId, signUp.user.id))
	if (!session) throw new Error('no session row created by signUpEmail')
	return {
		session: {
			session: session as unknown as Session,
			user: signUp.user as unknown as User,
		},
	}
}

export async function createInvite(overrides: { tier?: 'FREE' | 'PAID' | 'TRIAL' } = {}) {
	const caller = createCaller(await instanceManagerCtx())
	const email = `newbie-${crypto.randomUUID()}@example.test`
	const invite = await caller.organizationProvisioningInvite.create({
		email,
		tier: overrides.tier ?? 'FREE',
	})
	return { invite, email }
}

export function get(id: string) {
	return app.request(`/api/org-invite/${id}`)
}

export function post(id: string, body: unknown) {
	return app.request(`/api/org-invite/${id}/accept`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	})
}
