import {
	count,
	db,
	eq,
	messageAttachments,
	messages,
	operationMembers,
	operationPublicLinks,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { setUpMessagingFixture } from '../testing/messaging-fixture'
import { createCaller, signUpAndAuthenticate, waitFor } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

type Fixture = Awaited<ReturnType<typeof setUpMessagingFixture>>

// An upload as `POST /api/message-attachments` leaves it: no Message yet.
async function uploaded(
	fixture: Fixture,
	overrides: Partial<typeof messageAttachments.$inferInsert> = {},
): Promise<string> {
	const id = crypto.randomUUID()
	await db.insert(messageAttachments).values({
		id,
		operationId: fixture.operation.id,
		uploaderId: fixture.adminUserId,
		targetType: 'operation',
		mimeType: 'image/webp',
		size: 1234,
		name: 'photo-camion.jpg',
		width: 640,
		height: 480,
		...overrides,
	})
	return id
}

async function messageCount(operationId: string): Promise<number> {
	const [row] = await db
		.select({ n: count() })
		.from(messages)
		.where(eq(messages.operationId, operationId))
	return row?.n ?? 0
}

describe('message.send with attachments', () => {
	it('joins the uploads to the Message, text optional, and every reader gets them', async () => {
		const fixture = await setUpMessagingFixture()
		const image = await uploaded(fixture)
		const pdf = await uploaded(fixture, {
			mimeType: 'application/pdf',
			name: 'plan.pdf',
			width: null,
			height: null,
		})

		const sent = await createCaller(fixture.adminCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			attachmentIds: [image, pdf],
		})

		expect(sent.text).toBe('')
		expect(sent.attachments.map((file) => file.id)).toEqual([image, pdf])
		const listed = await createCaller(fixture.memberCtx).message.list({
			operationId: fixture.operation.id,
			kind: 'target',
			targetType: 'operation',
		})
		expect(listed.at(-1)?.attachments).toMatchObject([
			{ id: image, name: 'photo-camion.jpg', removed: false, width: 640 },
			{ id: pdf, name: 'plan.pdf', mimeType: 'application/pdf', height: null },
		])
		const threads = await createCaller(fixture.memberCtx).message.threads({
			operationId: fixture.operation.id,
		})
		const all = threads.find((thread) => thread.targetType === 'operation')
		expect(all?.lastMessage?.attachments).toHaveLength(2)
	})

	it('still refuses a Message with neither text nor attachment', async () => {
		const fixture = await setUpMessagingFixture()
		await expect(
			createCaller(fixture.adminCtx).message.send({
				operationId: fixture.operation.id,
				targetType: 'operation',
			}),
		).rejects.toMatchObject({ code: 'BAD_REQUEST' })
	})

	it('refuses more than 10 attachments', async () => {
		const fixture = await setUpMessagingFixture()
		await expect(
			createCaller(fixture.adminCtx).message.send({
				operationId: fixture.operation.id,
				targetType: 'operation',
				attachmentIds: Array.from({ length: 11 }, () => crypto.randomUUID()),
			}),
		).rejects.toThrow(/TOO_MANY_ATTACHMENTS/)
	})

	it.each([
		['an unknown id', async () => crypto.randomUUID()],
		[
			"another author's upload",
			async (fixture: Fixture) => uploaded(fixture, { uploaderId: fixture.memberUserId }),
		],
		[
			'an upload for another fil',
			async (fixture: Fixture) =>
				uploaded(fixture, { targetType: 'asset', targetAssetId: fixture.asset.id }),
		],
		[
			'an upload of another Operation',
			async (fixture: Fixture) => {
				const other = await setUpMessagingFixture()
				return uploaded(other, { uploaderId: fixture.adminUserId })
			},
		],
	])('refuses %s, and creates no Message', async (_, makeId) => {
		const fixture = await setUpMessagingFixture()
		const id = await makeId(fixture)

		await expect(
			createCaller(fixture.adminCtx).message.send({
				operationId: fixture.operation.id,
				targetType: 'operation',
				text: 'Avec pièce jointe',
				attachmentIds: [id],
			}),
		).rejects.toThrow(/INVALID_ATTACHMENT/)
		expect(await messageCount(fixture.operation.id)).toBe(0)
	})

	it('refuses an upload already joined to another Message', async () => {
		const fixture = await setUpMessagingFixture()
		const id = await uploaded(fixture)
		const send = (text: string) =>
			createCaller(fixture.adminCtx).message.send({
				operationId: fixture.operation.id,
				targetType: 'operation',
				text,
				attachmentIds: [id],
			})
		await send('Premier')

		await expect(send('Second')).rejects.toThrow(/INVALID_ATTACHMENT/)
		expect(await messageCount(fixture.operation.id)).toBe(1)
	})

	it('a resend of the same Message creates no second Message and keeps its files', async () => {
		const fixture = await setUpMessagingFixture()
		const fileId = await uploaded(fixture)
		const send = () =>
			createCaller(fixture.adminCtx).message.send({
				id: messageId,
				operationId: fixture.operation.id,
				targetType: 'operation',
				attachmentIds: [fileId],
			})
		const messageId = crypto.randomUUID()

		await send()
		const replayed = await send()

		expect(replayed.attachments.map((file) => file.id)).toEqual([fileId])
		expect(await messageCount(fixture.operation.id)).toBe(1)
	})

	it('refuses a resend of the same Message that names other files', async () => {
		const fixture = await setUpMessagingFixture()
		const messageId = crypto.randomUUID()
		const send = (fileId: string) =>
			createCaller(fixture.adminCtx).message.send({
				id: messageId,
				operationId: fixture.operation.id,
				targetType: 'operation',
				attachmentIds: [fileId],
			})
		await send(await uploaded(fixture))

		await expect(send(await uploaded(fixture))).rejects.toMatchObject({ code: 'CONFLICT' })
	})

	it('the Journal counts the files and never names them', async () => {
		const fixture = await setUpMessagingFixture()
		const images = [await uploaded(fixture), await uploaded(fixture)]

		await createCaller(fixture.adminCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			text: 'Photos du pont',
			attachmentIds: images,
		})

		const entry = await waitFor(async () => {
			const rows = await createCaller(fixture.adminCtx).logEntry.list({
				operationId: fixture.operation.id,
			})
			return rows.find((row) => row.code === 'MESSAGE_SENT')
		})
		expect(entry.content).toContain('Photos du pont (2 images)')
		expect(entry.content).not.toContain('photo-camion')
	})

	it('the public-link visitor sees the files without their names', async () => {
		const fixture = await setUpMessagingFixture()
		const { userId: visitorId, ctx: visitorCtx } = await signUpAndAuthenticate()
		await db.insert(operationPublicLinks).values({
			id: crypto.randomUUID(),
			operationId: fixture.operation.id,
			label: 'Prospect',
			secretHash: crypto.randomUUID(),
			serviceUserId: visitorId,
			operationType: 'REAL',
		})
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: fixture.operation.id,
			userId: visitorId,
			organizationId: fixture.org.id,
			role: 'OBSERVER',
		})
		await createCaller(fixture.adminCtx).message.send({
			operationId: fixture.operation.id,
			targetType: 'operation',
			attachmentIds: [await uploaded(fixture)],
		})

		const listed = await createCaller(visitorCtx).message.list({
			operationId: fixture.operation.id,
			kind: 'target',
			targetType: 'operation',
		})
		expect(listed.at(-1)?.attachments).toMatchObject([{ name: null, removed: false }])
	})
})
