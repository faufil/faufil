import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'

import { auth } from './auth'
import { db, pool } from './db'
import { authMembers } from './schema'

async function signUp() {
	const email = `member-schema-${crypto.randomUUID()}@example.test`
	return auth.api.signUpEmail({
		body: { email, password: 'correct-horse-battery-staple', name: 'Membership Test User' },
	})
}

async function createOrg(userId: string) {
	const createdOrg = await auth.api.createOrganization({
		body: { name: 'Membership Org', slug: crypto.randomUUID(), userId },
	})
	if (!createdOrg) throw new Error('createOrganization returned null')
	return createdOrg
}

describe('auth_members organizationRole/membershipStatus', () => {
	it('defaults the creator to ADMIN/ACTIVE, round-tripping correctly', async () => {
		const signUpResult = await signUp()
		const org = await createOrg(signUpResult.user.id)

		const [member] = await db
			.select()
			.from(authMembers)
			.where(eq(authMembers.userId, signUpResult.user.id))

		expect(member?.organizationRole).toBe('ADMIN')
		expect(member?.membershipStatus).toBe('ACTIVE')
		expect(member?.organizationId).toBe(org.id)
	})

	it('rejects an invalid organizationRole value', async () => {
		const signUpResult = await signUp()
		const org = await createOrg(signUpResult.user.id)
		const secondUser = await signUp()

		await expect(
			db.insert(authMembers).values({
				id: crypto.randomUUID(),
				organizationId: org.id,
				userId: secondUser.user.id,
				role: 'member',
				organizationRole: 'SUPERADMIN',
				membershipStatus: 'ACTIVE',
				createdAt: new Date(),
			}),
		).rejects.toThrow()
	})

	it('rejects an invalid membershipStatus value', async () => {
		const signUpResult = await signUp()
		const org = await createOrg(signUpResult.user.id)
		const secondUser = await signUp()

		await expect(
			db.insert(authMembers).values({
				id: crypto.randomUUID(),
				organizationId: org.id,
				userId: secondUser.user.id,
				role: 'member',
				organizationRole: 'MEMBER',
				membershipStatus: 'PENDING',
				createdAt: new Date(),
			}),
		).rejects.toThrow()
	})

	it('rejects a member row referencing a non-existent user', async () => {
		const signUpResult = await signUp()
		const org = await createOrg(signUpResult.user.id)

		await expect(
			db.insert(authMembers).values({
				id: crypto.randomUUID(),
				organizationId: org.id,
				userId: crypto.randomUUID(),
				role: 'member',
				organizationRole: 'MEMBER',
				membershipStatus: 'ACTIVE',
				createdAt: new Date(),
			}),
		).rejects.toThrow()
	})
})

afterAll(async () => {
	await pool.end()
})
