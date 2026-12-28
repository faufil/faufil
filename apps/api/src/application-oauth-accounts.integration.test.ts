// Which accounts may authorize an Application, and what a password reset
// does to the Applications already authorized.
import {
	auth,
	db,
	eq,
	observeResetPasswordUrl,
	pool,
	sessions,
	verifyApplicationAccessToken,
} from '@faufil/db'
import { type Context, appRouter, createCallerFactory } from '@faufil/shared'
import type { Session, User } from 'better-auth'
import { afterAll, describe, expect, it } from 'vitest'

import {
	CookieJar,
	PASSWORD,
	authorizeApplication,
	createPerson,
	getAuthorize,
	loopbackRedirect,
	refresh,
} from './application-oauth-test-helpers'
import { app } from './index'

const createCaller = createCallerFactory(appRouter)

afterAll(async () => {
	await pool.end()
})

async function adminCaller() {
	const email = `application-oauth-admin-${crypto.randomUUID()}@example.test`
	const signUp = await auth.api.signUpEmail({
		body: { email, password: PASSWORD, name: 'Application OAuth Admin' },
	})
	const [session] = await db.select().from(sessions).where(eq(sessions.userId, signUp.user.id))
	if (!session) throw new Error('no session row created by signUpEmail')
	const ctx: Context = {
		session: { session: session as unknown as Session, user: signUp.user as unknown as User },
	}
	return createCaller(ctx)
}

// A visitor's browser after opening a public demo link: signed in as its service account.
async function publicLinkVisitor(): Promise<CookieJar> {
	const caller = await adminCaller()
	const org = await caller.organization.create({
		name: 'Application OAuth Org',
		tag: `AOA-${crypto.randomUUID()}`,
	})
	const operation = await caller.operation.create({
		name: 'Application OAuth Op',
		owningOrganizationId: org.id,
		type: 'TRAINING',
	})
	const link = await caller.operationPublicLink.create({
		operationId: operation.id,
		label: 'Application OAuth Prospect',
	})
	const response = await app.request('/api/operation-public-link/exchange', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ operationId: operation.id, secret: link.secret }),
	})
	expect(response.status).toBe(200)
	const jar = new CookieJar()
	jar.store(response)
	return jar
}

describe('Application authorization, accounts', () => {
	it("refuses a public link's service account", async () => {
		const jar = await publicLinkVisitor()
		const response = await getAuthorize({ redirectUri: loopbackRedirect() }, jar)
		expect(response.status).toBe(403)
		expect(await response.json()).toMatchObject({ error: 'access_denied' })
	})

	it('cuts every Application when the password is reset by e-mail', async () => {
		const person = await createPerson()
		const { tokens } = await authorizeApplication(person)

		let resetUrl = ''
		observeResetPasswordUrl(({ url }) => {
			resetUrl = url
		})
		try {
			await auth.api.requestPasswordReset({
				body: { email: person.email, redirectTo: 'http://localhost:5173/reset-password' },
			})
		} finally {
			observeResetPasswordUrl(null)
		}
		const token = new URL(resetUrl).pathname.split('/').pop() ?? ''
		await auth.api.resetPassword({ body: { token, newPassword: 'another-horse-battery-staple' } })

		expect(await verifyApplicationAccessToken(tokens.access_token)).toBeNull()
		expect((await refresh(tokens.refresh_token)).status).toBe(400)
	})
})
