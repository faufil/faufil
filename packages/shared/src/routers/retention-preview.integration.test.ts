import { db, eq, operations, organizations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { sweepExpiredOperationHistory } from '../history-retention'
import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const DAY_MS = 24 * 60 * 60 * 1000

async function closedOperation(
	ctx: Parameters<typeof createCaller>[0],
	organizationId: string,
	daysAgo: number,
	anonymized = false,
): Promise<string> {
	const operation = await createCaller(ctx).operation.create({
		name: `Closed ${daysAgo} days ago`,
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
	const closedAt = new Date(Date.now() - daysAgo * DAY_MS)
	await db
		.update(operations)
		.set({ status: 'CLOSED', closedAt, historyAnonymizedAt: anonymized ? new Date() : null })
		.where(eq(operations.id, operation.id))
	return operation.id
}

// The count shown before a shorter retention window is saved.
describe('organization.retentionPreview', () => {
	it('counts the closed Operations the next sweep would anonymize, not those already anonymized', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		for (let i = 0; i < 4; i++) await closedOperation(ctx, org.id, 60)
		await closedOperation(ctx, org.id, 10)
		await closedOperation(ctx, org.id, 60, true)
		await createCaller(ctx).operation.create({
			name: 'Still open',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const caller = createCaller(ctx)

		const at30 = await caller.organization.retentionPreview({ id: org.id, retentionWindowDays: 30 })
		expect(at30.operationCount).toBe(4)
		const at180 = await caller.organization.retentionPreview({
			id: org.id,
			retentionWindowDays: 180,
		})
		expect(at180.operationCount).toBe(0)
		const at5 = await caller.organization.retentionPreview({ id: org.id, retentionWindowDays: 5 })
		expect(at5.operationCount).toBe(5)
	})

	it('announces exactly what the sweep then anonymizes', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const closedIds = [
			await closedOperation(ctx, org.id, 45),
			await closedOperation(ctx, org.id, 20),
		]
		const caller = createCaller(ctx)

		const preview = await caller.organization.retentionPreview({
			id: org.id,
			retentionWindowDays: 30,
		})
		await caller.organization.updateRetentionPolicy({ id: org.id, retentionWindowDays: 30 })
		await sweepExpiredOperationHistory()

		const rows = await Promise.all(
			closedIds.map(async (id) => {
				const [row] = await db.select().from(operations).where(eq(operations.id, id))
				return row?.historyAnonymizedAt
			}),
		)
		expect(rows.filter((stamp) => stamp != null)).toHaveLength(preview.operationCount)
		expect(preview.operationCount).toBe(1)
	})

	it('is reserved to the Organization Admins', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		for (const role of ['EDITOR', 'MEMBER'] as const) {
			const { ctx } = await signUpAndAuthenticate()
			await addOrganizationMember(org.betterAuthOrganizationId, ctx.session?.user.id ?? '', role)
			await expect(
				createCaller(ctx).organization.retentionPreview({ id: org.id, retentionWindowDays: 30 }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
		}
	})

	it('refuses a window outside 1 to 3 650 days', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		await expect(
			createCaller(ctx).organization.retentionPreview({ id: org.id, retentionWindowDays: 0 }),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})
})

describe('organization.updateRetentionPolicy bounds', () => {
	it('refuses 0, -5 and 3 651 days, accepts 1 and 3 650', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const caller = createCaller(adminCtx)

		for (const retentionWindowDays of [0, -5, 3651]) {
			await expect(
				caller.organization.updateRetentionPolicy({ id: org.id, retentionWindowDays }),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		}
		for (const retentionWindowDays of [1, 3650]) {
			const saved = await caller.organization.updateRetentionPolicy({
				id: org.id,
				retentionWindowDays,
			})
			expect(saved.retentionWindowDays).toBe(retentionWindowDays)
		}
	})

	it('a 0 already in the database stays readable', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		await db
			.update(organizations)
			.set({ retentionWindowDays: 0 })
			.where(eq(organizations.id, org.id))

		const read = await createCaller(adminCtx).organization.get({ id: org.id })
		expect(read?.retentionWindowDays).toBe(0)
	})
})
