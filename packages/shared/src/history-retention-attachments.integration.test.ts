import { db, eq, messageAttachments, operations, organizations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { sweepExpiredOperationHistory } from './history-retention'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'
import type { Context } from './trpc-context'

afterAll(async () => {
	await pool.end()
})

const DAY_MS = 24 * 60 * 60 * 1000

async function closeOperationAt(operationId: string, closedAt: Date): Promise<void> {
	await db
		.update(operations)
		.set({ status: 'CLOSED', closedAt })
		.where(eq(operations.id, operationId))
}

async function sentAttachment(ctx: Context, operationId: string, uploaderId: string) {
	const id = crypto.randomUUID()
	await db.insert(messageAttachments).values({
		id,
		operationId,
		uploaderId,
		targetType: 'operation',
		mimeType: 'image/webp',
		size: 100,
		name: 'photo.jpg',
	})
	await createCaller(ctx).message.send({
		operationId,
		targetType: 'operation',
		attachmentIds: [id],
	})
	return id
}

async function stored(id: string) {
	const [row] = await db.select().from(messageAttachments).where(eq(messageAttachments.id, id))
	return row
}

// The Message files go at the retention delay, with the History.
describe('sweepExpiredOperationHistory removes Message attachments', () => {
	it('removes them past the 180-day default, not at 179 days', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation: overdue } = await createOperationWithAssetAs(ctx, org.id)
		const { operation: fresh } = await createOperationWithAssetAs(ctx, org.id)
		const overdueFile = await sentAttachment(ctx, overdue.id, userId)
		const freshFile = await sentAttachment(ctx, fresh.id, userId)
		const now = new Date()
		await closeOperationAt(overdue.id, new Date(now.getTime() - 181 * DAY_MS))
		await closeOperationAt(fresh.id, new Date(now.getTime() - 179 * DAY_MS))

		await sweepExpiredOperationHistory(now)

		expect(await stored(overdueFile)).toMatchObject({ removedAt: now, name: null })
		expect(await stored(freshFile)).toMatchObject({ removedAt: null, name: 'photo.jpg' })
	})

	it("follows the Organization's custom delay", async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		await db
			.update(organizations)
			.set({ retentionWindowDays: 30 })
			.where(eq(organizations.id, org.id))
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const file = await sentAttachment(ctx, operation.id, userId)
		const now = new Date()
		await closeOperationAt(operation.id, new Date(now.getTime() - 31 * DAY_MS))

		await sweepExpiredOperationHistory(now)

		expect((await stored(file))?.removedAt).toEqual(now)
	})

	it('keeps them when the Operation was reopened before the delay', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const file = await sentAttachment(ctx, operation.id, userId)
		const now = new Date()
		await closeOperationAt(operation.id, new Date(now.getTime() - 100 * DAY_MS))
		await createCaller(ctx).operation.update({ id: operation.id, status: 'ACTIVE' })

		await sweepExpiredOperationHistory(new Date(now.getTime() + 200 * DAY_MS))

		expect((await stored(file))?.removedAt).toBeNull()
	})
})
