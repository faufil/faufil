// The Organisations of each person in the User directory: every one up to ten, then the first
// ten and the total, in the same number of queries whatever the number of rows.
import { db, eq, organizations, pool, users } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { listInstanceUsers } from './instance-users'
import { countPoolQueries } from './testing/count-pool-queries'
import { createOrganizationAs, signUpAndAuthenticate } from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function person(name: string, image: string | null) {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.update(users).set({ name, image }).where(eq(users.id, userId))
	return { userId, ctx }
}

describe('listInstanceUsers: the Organisations of each person', () => {
	async function memberOf(count: number, prefix: string, label: string) {
		const member = await person(`${prefix} ${label}`, null)
		const ids: string[] = []
		for (let index = 0; index < count; index++) {
			const org = await createOrganizationAs(member.ctx)
			await db
				.update(organizations)
				.set({
					name: `${label} ${index}`,
					logoUrl: index === 0 ? 'https://exemple.org/logo.png' : null,
				})
				.where(eq(organizations.id, org.id))
			ids.push(org.id)
		}
		return { ...member, organizationIds: ids }
	}

	it('every Organisation up to ten, then the first ten and the total', async () => {
		const prefix = `Orgs-${crypto.randomUUID()}`
		const none = await memberOf(0, prefix, 'Aucune')
		const one = await memberOf(1, prefix, 'Une')
		const two = await memberOf(2, prefix, 'Deux')
		const three = await memberOf(3, prefix, 'Trois')
		const twelve = await memberOf(12, prefix, 'Douze')

		const { rows } = await listInstanceUsers({ q: prefix, view: 'all', limit: 10 })
		const row = (id: string) => rows.find((entry) => entry.id === id)
		expect(row(none.userId)).toMatchObject({ organizationCount: 0, organizations: [] })
		expect(row(one.userId)).toMatchObject({
			organizationCount: 1,
			organizations: [
				{ id: one.organizationIds[0], name: 'Une 0', logoUrl: 'https://exemple.org/logo.png' },
			],
		})
		expect(row(two.userId)?.organizationCount).toBe(2)
		expect(row(two.userId)?.organizations.map((org) => [org.name, org.logoUrl])).toEqual([
			['Deux 0', 'https://exemple.org/logo.png'],
			['Deux 1', null],
		])
		expect(row(three.userId)?.organizationCount).toBe(3)
		expect(row(three.userId)?.organizations.map((org) => org.name)).toEqual([
			'Trois 0',
			'Trois 1',
			'Trois 2',
		])
		expect(row(twelve.userId)?.organizationCount).toBe(12)
		expect(row(twelve.userId)?.organizations).toHaveLength(10)
	})

	it('reads the page in the same number of queries, whatever the number of rows', async () => {
		const prefix = `Queries-${crypto.randomUUID()}`
		await memberOf(2, prefix, 'Premier')
		const measure = () =>
			countPoolQueries(() => listInstanceUsers({ q: prefix, view: 'all', limit: 50 }))
		const before = await measure()
		await memberOf(1, prefix, 'Deuxième')
		await memberOf(2, prefix, 'Troisième')
		await memberOf(3, prefix, 'Quatrième')
		expect(await measure()).toBe(before)
	})
})
