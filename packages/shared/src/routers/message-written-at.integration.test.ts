import { and, assignments, db, eq, messageAttachments, messages, operations, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { setUpMessagingFixture } from '../testing/messaging-fixture'
import { createCaller, defaultAssetTypeId, waitFor } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
// The server reads its clock once in the router and the database once at insert:
// the two land within this of each other in a test run.
const CLOCK_SLACK_MS = 5000

type Fixture = Awaited<ReturnType<typeof setUpMessagingFixture>>

// The fixture's Operation and Assignment are created "now"; a message written hours
// earlier needs both to exist by then, or the writing predates the Operation.
async function backdatedFixture(): Promise<Fixture> {
	const fixture = await setUpMessagingFixture()
	const longAgo = new Date(Date.now() - 24 * HOUR)
	await db
		.update(operations)
		.set({ createdAt: longAgo })
		.where(eq(operations.id, fixture.operation.id))
	await db
		.update(assignments)
		.set({ startedAt: longAgo })
		.where(
			and(
				eq(assignments.operationId, fixture.operation.id),
				eq(assignments.userId, fixture.memberUserId),
			),
		)
	return fixture
}

function sendAsMember(fixture: Fixture, input: { heldForMs?: number; attachmentIds?: string[] }) {
	return createCaller(fixture.memberCtx).message.send({
		operationId: fixture.operation.id,
		targetType: 'operation',
		text: input.attachmentIds ? '' : 'Victime prise en charge',
		...input,
	})
}

async function storedRow(id: string) {
	const [row] = await db.select().from(messages).where(eq(messages.id, id))
	if (!row) throw new Error('message not stored')
	return row
}

function expectHeldFor(row: { createdAt: Date; writtenAt: Date | null }, heldForMs: number) {
	expect(row.writtenAt).not.toBeNull()
	const held = row.createdAt.getTime() - (row.writtenAt as Date).getTime()
	expect(Math.abs(held - heldForMs)).toBeLessThan(CLOCK_SLACK_MS)
}

function journalEntryOf(fixture: Fixture, messageId: string) {
	return waitFor(async () => {
		const entries = await createCaller(fixture.adminCtx).logEntry.list({
			operationId: fixture.operation.id,
		})
		return entries.find((entry) => entry.targetId === messageId)
	})
}

describe('message.send — written_at', () => {
	it('a message held 3 h: written_at is the arrival minus 3 h, created_at the arrival', async () => {
		const fixture = await backdatedFixture()
		const before = Date.now()

		const sent = await sendAsMember(fixture, { heldForMs: 3 * HOUR })

		const row = await storedRow(sent.id)
		expect(Math.abs(row.createdAt.getTime() - before)).toBeLessThan(CLOCK_SLACK_MS)
		expectHeldFor(row, 3 * HOUR)
		expect(sent.writtenAt?.getTime()).toBe(row.writtenAt?.getTime())
	})

	it('a phone clock one hour ahead does not move the writing', async () => {
		const fixture = await backdatedFixture()
		// The outbox stamps and measures with the same wrong clock: the gap is still 3 h.
		const phoneNow = Date.now() + HOUR
		const entryCreatedAt = phoneNow - 3 * HOUR

		const sent = await sendAsMember(fixture, { heldForMs: phoneNow - entryCreatedAt })

		const expected = Date.now() - 3 * HOUR
		expect(Math.abs((sent.writtenAt as Date).getTime() - expected)).toBeLessThan(CLOCK_SLACK_MS)
	})

	it.each([
		['absent', undefined],
		['negative', -MINUTE],
		['before the Operation existed', 48 * HOUR],
	])('heldForMs %s: written_at is null and the message goes through', async (_label, heldForMs) => {
		const fixture = await backdatedFixture()

		const sent = await sendAsMember(fixture, { heldForMs })

		expect((await storedRow(sent.id)).writtenAt).toBeNull()
		expect(sent.writtenAt).toBeNull()
		expect((await journalEntryOf(fixture, sent.id)).occurredAt).toBeNull()
	})

	it('a resend of the same message changes nothing', async () => {
		const fixture = await backdatedFixture()
		const id = crypto.randomUUID()
		const send = (heldForMs: number) =>
			createCaller(fixture.memberCtx).message.send({
				id,
				operationId: fixture.operation.id,
				targetType: 'operation',
				text: 'Renvoi',
				heldForMs,
			})

		const first = await send(3 * HOUR)
		const resent = await send(3 * HOUR + 10 * MINUTE)

		expect(resent.writtenAt?.getTime()).toBe(first.writtenAt?.getTime())
	})

	it('a message with files: same result', async () => {
		const fixture = await backdatedFixture()
		const fileId = crypto.randomUUID()
		await db.insert(messageAttachments).values({
			id: fileId,
			operationId: fixture.operation.id,
			uploaderId: fixture.memberUserId,
			targetType: 'operation',
			mimeType: 'image/webp',
			size: 1234,
			name: 'constat.jpg',
			width: 640,
			height: 480,
		})

		const sent = await sendAsMember(fixture, { heldForMs: 3 * HOUR, attachmentIds: [fileId] })

		expect(sent.attachments.map((file) => file.id)).toEqual([fileId])
		expectHeldFor(await storedRow(sent.id), 3 * HOUR)
	})

	it('a change of Moyen between writing and arrival: the message keeps the Moyen it was written in', async () => {
		const fixture = await backdatedFixture()
		const { adminCtx, operation, org, asset, memberUserId } = fixture
		const secondAsset = await createCaller(adminCtx).asset.create({
			name: 'Ambulance 2',
			assetTypeId: await defaultAssetTypeId(adminCtx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: asset.statusId,
		})
		await createCaller(adminCtx).assignment.assign({
			operationId: operation.id,
			userId: memberUserId,
			assetId: secondAsset.id,
		})

		// Received while crewing the second Moyen, written 3 h ago in the first.
		const late = await sendAsMember(fixture, { heldForMs: 3 * HOUR })

		expect(late.authorAssetId).toBe(asset.id)
		const listed = await createCaller(adminCtx).message.list({
			operationId: operation.id,
			kind: 'mine',
		})
		expect(listed.find((m) => m.id === late.id)?.authorAssetId).toBe(asset.id)
	})

	it('the fil stays in arrival order, the Journal goes by writing time', async () => {
		const fixture = await backdatedFixture()

		const onTime = await sendAsMember(fixture, {})
		const late = await sendAsMember(fixture, { heldForMs: 3 * HOUR })

		const fil = await createCaller(fixture.adminCtx).message.list({
			operationId: fixture.operation.id,
			kind: 'target',
			targetType: 'operation',
		})
		expect(fil.map((m) => m.id)).toEqual([onTime.id, late.id])

		const lateEntry = await journalEntryOf(fixture, late.id)
		await journalEntryOf(fixture, onTime.id)
		expect(lateEntry.occurredAt?.getTime()).toBe(late.writtenAt?.getTime())
		const journal = await createCaller(fixture.adminCtx).logEntry.list({
			operationId: fixture.operation.id,
		})
		// Newest first: the on-time message, received before the late one, sits above it.
		const order = journal.map((entry) => entry.targetId)
		expect(order.indexOf(onTime.id)).toBeGreaterThanOrEqual(0)
		expect(order.indexOf(onTime.id)).toBeLessThan(order.indexOf(late.id))
	})

	it('a Journal filter of 14:00–15:00 finds a message written at 14:02 and received at 17:31', async () => {
		const fixture = await backdatedFixture()
		const heldForMs = 3 * HOUR + 29 * MINUTE
		const late = await sendAsMember(fixture, { heldForMs })
		await journalEntryOf(fixture, late.id)

		const receivedAt = (await storedRow(late.id)).createdAt.getTime()
		const writingHour = {
			from: new Date(receivedAt - heldForMs - 2 * MINUTE),
			to: new Date(receivedAt - heldForMs + 58 * MINUTE),
		}
		const arrivalHour = {
			from: new Date(receivedAt - 31 * MINUTE),
			to: new Date(receivedAt + 29 * MINUTE),
		}
		const caller = createCaller(fixture.adminCtx)
		const list = (filter: { from: Date; to: Date }) =>
			caller.logEntry.list({ operationId: fixture.operation.id, filter })
		const exported = (filter: { from: Date; to: Date }) =>
			caller.logEntry.exportEntries({ operationId: fixture.operation.id, filter, format: 'csv' })

		expect((await list(writingHour)).map((e) => e.targetId)).toContain(late.id)
		expect((await list(arrivalHour)).map((e) => e.targetId)).not.toContain(late.id)
		const exportedRows = await exported(writingHour)
		expect(exportedRows.find((row) => row.occurredAt !== null)?.occurredAt?.getTime()).toBe(
			late.writtenAt?.getTime(),
		)
	})
})
