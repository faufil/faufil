import { db, eq, messageAttachments, operationMembers, pool } from '@faufil/db'
import type { OperationRole } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { type RealtimeEvent, realtimeEventBus } from '../realtime-events'
import { setUpMessagingFixture } from '../testing/messaging-fixture'
import { createCaller, signUpAndAuthenticate, waitFor } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

type Fixture = Awaited<ReturnType<typeof setUpMessagingFixture>>

// A file joined to a Message sent by the Admin to the whole Operation.
async function sentFile(fixture: Fixture, mimeType = 'image/webp') {
	const id = crypto.randomUUID()
	await db.insert(messageAttachments).values({
		id,
		operationId: fixture.operation.id,
		uploaderId: fixture.adminUserId,
		targetType: 'operation',
		mimeType,
		size: 1234,
		name: 'photo-camion.jpg',
	})
	const message = await createCaller(fixture.adminCtx).message.send({
		operationId: fixture.operation.id,
		targetType: 'operation',
		text: 'Le pont',
		attachmentIds: [id],
	})
	return { id, messageId: message.id }
}

async function memberWithRole(fixture: Fixture, role: OperationRole) {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: fixture.operation.id,
		userId,
		organizationId: fixture.org.id,
		role,
	})
	return ctx
}

async function row(id: string) {
	const [file] = await db.select().from(messageAttachments).where(eq(messageAttachments.id, id))
	return file
}

function captureEvents(): { events: RealtimeEvent[]; stop: () => void } {
	const events: RealtimeEvent[] = []
	const listener = (event: RealtimeEvent) => events.push(event)
	realtimeEventBus.emitter.on('event', listener)
	return { events, stop: () => realtimeEventBus.emitter.off('event', listener) }
}

describe('message.removeAttachment', () => {
	it('the Admin removes a file: name cleared, Message and its text kept', async () => {
		const fixture = await setUpMessagingFixture()
		const file = await sentFile(fixture)

		await createCaller(fixture.adminCtx).message.removeAttachment({ attachmentId: file.id })

		const stored = await row(file.id)
		expect(stored?.removedAt).toBeInstanceOf(Date)
		expect(stored?.name).toBeNull()
		const listed = await createCaller(fixture.memberCtx).message.list({
			operationId: fixture.operation.id,
			kind: 'target',
			targetType: 'operation',
		})
		const message = listed.find((m) => m.id === file.messageId)
		expect(message?.text).toBe('Le pont')
		expect(message?.attachments).toMatchObject([{ id: file.id, name: null, removed: true }])
	})

	it.each(['EDITOR', 'MEMBER', 'ACTEUR', 'OBSERVER'] as const)(
		'refuses the %s and leaves the file in place',
		async (role) => {
			const fixture = await setUpMessagingFixture()
			const file = await sentFile(fixture)
			const ctx = await memberWithRole(fixture, role)

			await expect(
				createCaller(ctx).message.removeAttachment({ attachmentId: file.id }),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
			expect((await row(file.id))?.removedAt).toBeNull()
		},
	)

	it('refuses an Admin of another Operation', async () => {
		const fixture = await setUpMessagingFixture()
		const other = await setUpMessagingFixture()
		const file = await sentFile(fixture)

		await expect(
			createCaller(other.adminCtx).message.removeAttachment({ attachmentId: file.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('answers NOT_FOUND for an unknown id', async () => {
		const fixture = await setUpMessagingFixture()
		await expect(
			createCaller(fixture.adminCtx).message.removeAttachment({
				attachmentId: crypto.randomUUID(),
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('tells open screens, and logs who removed what kind of file, without its name', async () => {
		const fixture = await setUpMessagingFixture()
		const file = await sentFile(fixture, 'application/pdf')
		const capture = captureEvents()

		try {
			await createCaller(fixture.adminCtx).message.removeAttachment({ attachmentId: file.id })
		} finally {
			capture.stop()
		}

		expect(capture.events).toContainEqual({
			type: 'message.attachmentRemoved',
			operationId: fixture.operation.id,
			messageId: file.messageId,
			attachmentId: file.id,
		})
		const entry = await waitFor(async () => {
			const rows = await createCaller(fixture.adminCtx).logEntry.list({
				operationId: fixture.operation.id,
			})
			return rows.find((r) => r.code === 'MESSAGE_ATTACHMENT_REMOVED')
		})
		expect(entry.content).toBe('Document retiré')
		expect(entry.authorId).toBe(fixture.adminUserId)
		expect(entry.content).not.toContain('photo-camion')
	})

	it('a second call changes nothing more: no second event, no second Journal entry', async () => {
		const fixture = await setUpMessagingFixture()
		const file = await sentFile(fixture)
		const admin = createCaller(fixture.adminCtx)
		await admin.message.removeAttachment({ attachmentId: file.id })
		const firstRemovedAt = (await row(file.id))?.removedAt
		const capture = captureEvents()

		try {
			await admin.message.removeAttachment({ attachmentId: file.id })
		} finally {
			capture.stop()
		}

		expect((await row(file.id))?.removedAt).toEqual(firstRemovedAt)
		expect(capture.events.filter((e) => e.type === 'message.attachmentRemoved')).toEqual([])
		const entries = await admin.logEntry.list({ operationId: fixture.operation.id })
		expect(entries.filter((e) => e.code === 'MESSAGE_ATTACHMENT_REMOVED')).toHaveLength(1)
	})
})
