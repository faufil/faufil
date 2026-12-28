import { generateId } from '@faufil/domain'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { auth } from './auth'
import { db, pool } from './db'
import { organizations } from './schema'

async function createAuthOrganization() {
	const email = `org-schema-${crypto.randomUUID()}@example.test`
	const signUpResult = await auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Org Schema Test User' },
	})
	const createdOrg = await auth.api.createOrganization({
		body: {
			name: 'Auth Org',
			slug: crypto.randomUUID(),
			userId: signUpResult.user.id,
		},
	})
	if (!createdOrg) throw new Error('createOrganization returned null')
	return createdOrg
}

describe('organizations table', () => {
	it('round-trips all columns on insert', async () => {
		const authOrg = await createAuthOrganization()
		const id = generateId()

		await db.insert(organizations).values({
			id,
			betterAuthOrganizationId: authOrg.id,
			name: 'Valley Rescue',
			tag: `RC-${crypto.randomUUID()}`,
			logoUrl: 'https://example.test/logo.png',
			tier: 'PAID',
		})

		const [row] = await db.select().from(organizations).where(eq(organizations.id, id))

		expect(row?.name).toBe('Valley Rescue')
		expect(row?.tier).toBe('PAID')
		expect(row?.logoUrl).toBe('https://example.test/logo.png')
		expect(row?.betterAuthOrganizationId).toBe(authOrg.id)
	})

	it('defaults tier to FREE when omitted', async () => {
		const authOrg = await createAuthOrganization()
		const id = generateId()

		await db.insert(organizations).values({
			id,
			betterAuthOrganizationId: authOrg.id,
			name: 'Street Medical',
			tag: `SM-${crypto.randomUUID()}`,
		})

		const [row] = await db.select().from(organizations).where(eq(organizations.id, id))
		expect(row?.tier).toBe('FREE')
	})

	it('rejects two organizations with the same tag', async () => {
		const tag = `DUP-${crypto.randomUUID()}`
		const authOrgA = await createAuthOrganization()
		await db.insert(organizations).values({
			id: generateId(),
			betterAuthOrganizationId: authOrgA.id,
			name: 'First',
			tag,
		})

		const authOrgB = await createAuthOrganization()
		await expect(
			db.insert(organizations).values({
				id: generateId(),
				betterAuthOrganizationId: authOrgB.id,
				name: 'Second',
				tag,
			}),
		).rejects.toThrow()
	})

	it('rejects an invalid tier value', async () => {
		const authOrg = await createAuthOrganization()
		await expect(
			db.insert(organizations).values({
				id: generateId(),
				betterAuthOrganizationId: authOrg.id,
				name: 'Invalid Tier Org',
				tag: `IT-${crypto.randomUUID()}`,
				tier: 'ENTERPRISE' as 'FREE' | 'PAID',
			}),
		).rejects.toThrow()
	})

	it('updates updated_at on write while leaving created_at unchanged', async () => {
		const authOrg = await createAuthOrganization()
		const id = generateId()
		await db.insert(organizations).values({
			id,
			betterAuthOrganizationId: authOrg.id,
			name: 'Trigger Test Org',
			tag: `TT-${crypto.randomUUID()}`,
		})
		const [before] = await db.select().from(organizations).where(eq(organizations.id, id))

		await new Promise((resolve) => setTimeout(resolve, 10))
		await db.update(organizations).set({ name: 'Renamed Org' }).where(eq(organizations.id, id))
		const [after] = await db.select().from(organizations).where(eq(organizations.id, id))

		expect(after?.createdAt).toEqual(before?.createdAt)
		expect(after?.updatedAt.getTime()).toBeGreaterThan(before?.updatedAt.getTime() ?? 0)
	})

	it('actually removes the row on delete (no soft-delete filtering)', async () => {
		const authOrg = await createAuthOrganization()
		const id = generateId()
		await db.insert(organizations).values({
			id,
			betterAuthOrganizationId: authOrg.id,
			name: 'To Delete',
			tag: `DEL-${crypto.randomUUID()}`,
		})

		await db.delete(organizations).where(eq(organizations.id, id))

		const rows = await db.select().from(organizations).where(eq(organizations.id, id))
		expect(rows).toHaveLength(0)
	})
})

afterAll(async () => {
	await pool.end()
})
