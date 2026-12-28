import { auth, authOrganizations, db, eq, organizations, pool } from '@faufil/db'
import { provisionOrganization } from '@faufil/shared'
import { afterAll, describe, expect, it } from 'vitest'

import { provisionWithDerivedTag } from './org-invite-tag'

// Initials of 8 random capitals: the derived tag is unique to this run, on a
// database other runs share.
function randomName(): { name: string; base: string } {
	const letters = Array.from({ length: 8 }, () =>
		String.fromCharCode(65 + Math.floor(Math.random() * 26)),
	)
	return { name: letters.map((l) => `${l}ab`).join(' '), base: letters.join('') }
}

async function newUserId(): Promise<string> {
	const signUp = await auth.api.signUpEmail({
		body: {
			email: `org-invite-tag-${crypto.randomUUID()}@example.test`,
			password: 'correct-horse-battery-staple',
			name: 'Owner',
		},
	})
	return signUp.user.id
}

async function orgWithTag(tag: string) {
	const [row] = await db.select().from(organizations).where(eq(organizations.tag, tag))
	return row
}

describe('provisionWithDerivedTag', () => {
	afterAll(() => pool.end())

	it('does not retry when provisioning fails after writing', async () => {
		const { name, base } = randomName()
		const ownerUserId = await newUserId()
		let attempts = 0
		const failure = new Error('template insert failed')

		await expect(
			provisionWithDerivedTag(name, async (tag) => {
				attempts++
				await provisionOrganization({ ownerUserId, name, tag })
				throw failure
			}),
		).rejects.toBe(failure)

		expect(attempts).toBe(1)
		expect(await orgWithTag(`${base}2`)).toBeUndefined()
	})

	it('tries the next tag when Better Auth finds the slug taken', async () => {
		const { name, base } = randomName()
		const [ownerUserId, racerUserId] = await Promise.all([newUserId(), newUserId()])
		const tags: string[] = []

		const organization = await provisionWithDerivedTag(name, async (tag) => {
			tags.push(tag)
			if (tags.length === 1) {
				await provisionOrganization({ ownerUserId: racerUserId, name: 'Racer', tag })
			}
			return provisionOrganization({ ownerUserId, name, tag })
		})

		expect(tags).toEqual([base, `${base}2`])
		expect(organization.tag).toBe(`${base}2`)
	})

	it('tries the next tag when the slug index refuses the write', async () => {
		const { name, base } = randomName()
		const tags: string[] = []
		const insertSlug = (slug: string) =>
			db
				.insert(authOrganizations)
				.values({ id: crypto.randomUUID(), name, slug, createdAt: new Date() })

		const result = await provisionWithDerivedTag(name, async (tag) => {
			tags.push(tag)
			// The racer's row, then this attempt's own: the unique index refuses it.
			if (tags.length === 1) await insertSlug(tag)
			await insertSlug(tag)
			return tag
		})

		expect(tags).toEqual([base, `${base}2`])
		expect(result).toBe(`${base}2`)
	})
})
