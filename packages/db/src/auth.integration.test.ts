import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { auth } from './auth'
import { db, pool } from './db'
import { authOrganizations, users } from './schema'

describe('Better Auth wiring', () => {
	it('creating a user via signUpEmail results in a row visible through the Drizzle client', async () => {
		const email = `auth-wiring-${crypto.randomUUID()}@example.test`

		const signUpResult = await auth.api.signUpEmail({
			body: { email, password: 'correct-horse-battery-staple', name: 'Test User' },
		})

		const rows = await db.select().from(users).where(eq(users.id, signUpResult.user.id))

		expect(rows).toHaveLength(1)
		expect(rows[0]?.email).toBe(email)
	})

	it("creating an organization via Better Auth's organization plugin results in a row visible through the Drizzle client", async () => {
		const email = `auth-wiring-org-${crypto.randomUUID()}@example.test`
		const signUpResult = await auth.api.signUpEmail({
			body: { email, password: 'correct-horse-battery-staple', name: 'Org Creator' },
		})

		const orgName = `Test Org ${crypto.randomUUID()}`
		const createdOrg = await auth.api.createOrganization({
			body: { name: orgName, slug: crypto.randomUUID(), userId: signUpResult.user.id },
		})

		if (!createdOrg) {
			throw new Error('createOrganization returned null')
		}

		const rows = await db
			.select()
			.from(authOrganizations)
			.where(eq(authOrganizations.id, createdOrg.id))

		expect(rows).toHaveLength(1)
		expect(rows[0]?.name).toBe(orgName)
	})
})

afterAll(async () => {
	// node-postgres Pool keeps the process alive otherwise.
	await pool.end()
})
