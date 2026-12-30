import {
	authMembers,
	db,
	eq,
	feedback,
	inArray,
	instanceManagers,
	organizationProvisioningInvites,
	organizations,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { purgeExpiredFeedback, purgeExpiredTrialInvites } from './contact-data-retention'
import { createCaller, createOrganizationAs, signUpAndAuthenticate } from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const DAY_MS = 86_400_000
const now = new Date()
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS)
const inDays = (days: number) => new Date(now.getTime() + days * DAY_MS)

type InviteRow = typeof organizationProvisioningInvites.$inferInsert

async function insertInvite(
	row: Partial<InviteRow> & { tier: InviteRow['tier']; createdAt: Date },
) {
	const id = crypto.randomUUID()
	await db.insert(organizationProvisioningInvites).values({
		id,
		email: `invite-${id}@example.test`,
		expiresAt: row.expiresAt ?? new Date(row.createdAt.getTime() + 14 * DAY_MS),
		...row,
	})
	return id
}

async function remainingInvites(ids: string[]) {
	const rows = await db
		.select({ id: organizationProvisioningInvites.id })
		.from(organizationProvisioningInvites)
		.where(inArray(organizationProvisioningInvites.id, ids))
	return rows.map((r) => r.id)
}

async function insertFeedback(createdAt: Date, status: 'new' | 'archived') {
	const id = crypto.randomUUID()
	await db.insert(feedback).values({
		id,
		kind: 'bug',
		body: 'La carte ne charge pas',
		status,
		app: 'field',
		platform: 'android',
		appVersion: 'abc123',
		locale: 'fr',
		submitterUserId: crypto.randomUUID(),
		submitterLabel: 'Testeur',
		deviceId: 'device-1',
		diagnosticLog: 'trace',
		createdAt,
	})
	return id
}

async function remainingFeedback(ids: string[]) {
	const rows = await db.select({ id: feedback.id }).from(feedback).where(inArray(feedback.id, ids))
	return rows.map((r) => r.id)
}

describe('purgeExpiredTrialInvites', () => {
	it('deletes a finished TRIAL invite past 180 days and keeps the rest', async () => {
		const usedOld = await insertInvite({
			tier: 'TRIAL',
			createdAt: daysAgo(181),
			usedAt: daysAgo(180),
		})
		const revokedOld = await insertInvite({
			tier: 'TRIAL',
			createdAt: daysAgo(181),
			revokedAt: daysAgo(181),
		})
		const expiredOld = await insertInvite({ tier: 'TRIAL', createdAt: daysAgo(181) })
		const usedRecent = await insertInvite({
			tier: 'TRIAL',
			createdAt: daysAgo(179),
			usedAt: daysAgo(179),
		})
		const stillValidOld = await insertInvite({
			tier: 'TRIAL',
			createdAt: daysAgo(181),
			expiresAt: inDays(1),
		})
		const freeOld = await insertInvite({
			tier: 'FREE',
			createdAt: daysAgo(181),
			usedAt: daysAgo(180),
		})

		const deleted = await purgeExpiredTrialInvites(now)

		expect(deleted).toBeGreaterThanOrEqual(3)
		expect(
			await remainingInvites([usedOld, revokedOld, expiredOld, usedRecent, stillValidOld, freeOld]),
		).toEqual(expect.arrayContaining([usedRecent, stillValidOld, freeOld]))
		expect(await remainingInvites([usedOld, revokedOld, expiredOld])).toEqual([])

		expect(await purgeExpiredTrialInvites(now)).toBe(0)
	})

	it('leaves the Organization created from a deleted invite, with its members', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const organization = await createOrganizationAs(ctx)
		const invite = await insertInvite({
			tier: 'TRIAL',
			createdAt: daysAgo(181),
			usedAt: daysAgo(181),
			organizationId: organization.id,
		})

		await purgeExpiredTrialInvites(now)

		expect(await remainingInvites([invite])).toEqual([])
		const [org] = await db.select().from(organizations).where(eq(organizations.id, organization.id))
		expect(org).toBeDefined()
		const members = await db.select().from(authMembers).where(eq(authMembers.userId, userId))
		expect(members.length).toBeGreaterThan(0)
	})
})

describe('purgeExpiredFeedback', () => {
	it('deletes feedback past 180 days whatever its status, and keeps the recent ones', async () => {
		const oldNew = await insertFeedback(daysAgo(181), 'new')
		const oldArchived = await insertFeedback(daysAgo(181), 'archived')
		const recentNew = await insertFeedback(daysAgo(179), 'new')
		const recentArchived = await insertFeedback(daysAgo(179), 'archived')

		expect(await purgeExpiredFeedback(now)).toBeGreaterThanOrEqual(2)
		expect(await remainingFeedback([oldNew, oldArchived, recentNew, recentArchived])).toEqual(
			expect.arrayContaining([recentNew, recentArchived]),
		)
		expect(await remainingFeedback([oldNew, oldArchived])).toEqual([])

		expect(await purgeExpiredFeedback(now)).toBe(0)
	})
})

describe('instance administration after a purge', () => {
	it('still lists invites, feedback and the registry', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })
		const caller = createCaller(ctx)
		const created = await caller.organizationProvisioningInvite.create({
			email: `purged-${crypto.randomUUID()}@example.test`,
			tier: 'TRIAL',
		})
		await caller.organizationProvisioningInvite.revoke({ id: created.id })
		await db
			.update(organizationProvisioningInvites)
			.set({ createdAt: daysAgo(181) })
			.where(eq(organizationProvisioningInvites.id, created.id))
		const feedbackId = await insertFeedback(daysAgo(181), 'new')

		await purgeExpiredTrialInvites(now)
		await purgeExpiredFeedback(now)

		const invites = await caller.organizationProvisioningInvite.list()
		expect(invites.some((i) => i.id === created.id)).toBe(false)
		const items = await caller.feedback.list({})
		expect(items.some((i) => i.id === feedbackId)).toBe(false)
		await expect(caller.feedback.get({ id: feedbackId })).rejects.toMatchObject({
			code: 'NOT_FOUND',
		})
		const registry = await caller.instanceAdmin.listAuditLog({ actorUserId: userId })
		expect(registry.rows.some((r) => r.targetId === created.id)).toBe(true)
	})
})
