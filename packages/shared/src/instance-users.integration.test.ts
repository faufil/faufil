import { agents, db, eq, instanceManagers, pool, sessions, users } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { findInstanceUserDetail, listInstanceUsers } from './instance-users'
import {
	addOrganizationMember,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const DAY = 24 * 60 * 60 * 1000

async function named(prefix: string, label: string) {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db
		.update(users)
		.set({ name: `${prefix} ${label}` })
		.where(eq(users.id, userId))
	return { userId, ctx }
}

describe('listInstanceUsers views (mockup admin-06)', () => {
	it('filters and counts managers, Agents and people absent for 15 days, within the search', async () => {
		const prefix = `Views-${crypto.randomUUID()}`
		const manager = await named(prefix, 'Manager')
		await db.insert(instanceManagers).values({ userId: manager.userId })
		const agent = await named(prefix, 'Agent')
		await db.insert(agents).values({ userId: agent.userId })
		// Verified, last session 20 days ago: absent.
		const absent = await named(prefix, 'Absent')
		await db.update(users).set({ emailVerified: true }).where(eq(users.id, absent.userId))
		await db
			.update(sessions)
			.set({ createdAt: new Date(Date.now() - 20 * DAY) })
			.where(eq(sessions.userId, absent.userId))
		// Signed in just now: not absent.
		const recent = await named(prefix, 'Recent')
		await db.update(users).set({ emailVerified: true }).where(eq(users.id, recent.userId))
		const org = await createOrganizationAs(manager.ctx)
		await addOrganizationMember(org.betterAuthOrganizationId, recent.userId, 'EDITOR')

		const all = await listInstanceUsers({ q: prefix, view: 'all', limit: 10 })
		expect(all.viewCounts).toEqual({ all: 4, managers: 1, absent: 1, agents: 1 })
		expect(all.rows.find((row) => row.id === manager.userId)).toMatchObject({
			isInstanceManager: true,
			isAgent: false,
			organizationCount: 1,
		})
		expect(all.rows.find((row) => row.id === agent.userId)).toMatchObject({ isAgent: true })
		expect(all.rows.find((row) => row.id === recent.userId)).toMatchObject({
			organizationCount: 1,
		})

		const ids = async (view: 'managers' | 'absent' | 'agents') =>
			(await listInstanceUsers({ q: prefix, view, limit: 10 })).rows.map((row) => row.id)
		expect(await ids('managers')).toEqual([manager.userId])
		expect(await ids('agents')).toEqual([agent.userId])
		expect(await ids('absent')).toEqual([absent.userId])
	})

	it('counts only on the first page', async () => {
		const prefix = `Pages-${crypto.randomUUID()}`
		await named(prefix, 'A')
		await named(prefix, 'B')
		const first = await listInstanceUsers({ q: prefix, view: 'all', limit: 1 })
		expect(first.viewCounts?.all).toBe(2)
		expect(first.nextCursor).not.toBeNull()
		const second = await listInstanceUsers({
			q: prefix,
			view: 'all',
			limit: 1,
			cursor: first.nextCursor,
		})
		expect(second.rows).toHaveLength(1)
		expect(second.viewCounts).toBeNull()
	})
})

describe('findInstanceUserDetail', () => {
	it('says whether the person is an Instance Manager', async () => {
		const { userId } = await signUpAndAuthenticate()
		expect(await findInstanceUserDetail(userId)).toMatchObject({ isInstanceManager: false })
		await db.insert(instanceManagers).values({ userId })
		expect(await findInstanceUserDetail(userId)).toMatchObject({
			isInstanceManager: true,
			isAgent: false,
		})
	})
})
