import { db, eq, logEntries, meshcoreReplies, pool, users } from '@faufil/db'
import { base64UrlDecode, base64UrlEncode, generateId, smsSosAttemptShortId } from '@faufil/domain'
import { type ReplyItem, decodeReplyItem, encodeReplyAck, verifyReplyItem } from '@faufil/meshcore'
import { afterAll, describe, expect, it } from 'vitest'

import { smsRecordKey } from '../sms-record-key'
import { setUpRelay, signedRecord } from '../testing/relay-fixture'
import { waitFor } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const BEACON = { kind: 'beacon' as const, connectorType: 'meshcore', hops: 1 }
const HERE = { lat: 44.68241, lon: 6.12345, accuracyMeters: 12 }

type Setup = Awaited<ReturnType<typeof setUpRelay>>

function itemOf(encoded: string): ReplyItem {
	const bytes = base64UrlDecode(encoded)
	const item = bytes && decodeReplyItem(bytes)
	if (!item) throw new Error('not a reply')
	return item
}

const repliesOf = (operationId: string) =>
	db.select().from(meshcoreReplies).where(eq(meshcoreReplies.operationId, operationId))

/** A position of `who` heard by C's beacon: she is then reachable by radio. */
async function heardByBeacon(setup: Setup, who: Setup['a']) {
	const record = signedRecord(setup.operation.id, {
		userId: who.userId,
		assetId: who.asset.id,
		position: HERE,
	})
	await setup.c.caller.sms.depositRecords({
		operationId: setup.operation.id,
		records: [record],
		channel: BEACON,
	})
}

async function ack(setup: Setup, number: number, signerId: string, recipientId = signerId) {
	const op = setup.operation.id
	const bytes = encodeReplyAck(
		{ number, recipientUserId: recipientId },
		op,
		smsRecordKey(op, signerId),
	)
	return setup.c.caller.meshcore.acknowledgeReplies({
		operationId: op,
		acks: [base64UrlEncode(bytes)],
	})
}

describe('the Coordination answers by radio', () => {
	it('gives back « reçu » at once for a SOS heard by beacon, signed for its author only', async () => {
		const setup = await setUpRelay()
		const { operation, a, b, c } = setup
		const op = operation.id
		const sos = signedRecord(op, { userId: a.userId, assetId: a.asset.id, sosAttemptId: 'try-1' })

		const [first] = await c.caller.sms.depositRecords({
			operationId: op,
			records: [sos],
			channel: BEACON,
		})
		expect(first?.status).toBe('accepted')
		const reply = itemOf(first?.reply ?? '')
		expect(reply).toMatchObject({
			type: 'reply',
			content: { kind: 'sosReceived', sosAttemptShortId: smsSosAttemptShortId('try-1') },
		})
		expect(verifyReplyItem(reply, op, a.userId, smsRecordKey(op, a.userId))).toBe(true)
		expect(verifyReplyItem(reply, op, b.userId, smsRecordKey(op, b.userId))).toBe(false)

		// The SOS repeated until the answer: the same reply, the same number.
		const [again] = await b.caller.sms.depositRecords({
			operationId: op,
			records: [sos],
			channel: BEACON,
		})
		expect(again?.status).toBe('known')
		expect(again?.reply).toBe(first?.reply)
		// By SMS, the radio has nothing to send back.
		const [bySms] = await b.caller.sms.depositRecords({ operationId: op, records: [sos] })
		expect(bySms?.reply).toBeUndefined()
		expect(await repliesOf(op)).toHaveLength(1)
	})

	it('sends « pris en charge » with the name of who took it, and nothing else of a person', async () => {
		const setup = await setUpRelay()
		const { operation, admin, adminId, a, c } = setup
		const op = operation.id
		const sos = signedRecord(op, { userId: a.userId, assetId: a.asset.id, sosAttemptId: 'try-2' })
		const [deposit] = await c.caller.sms.depositRecords({
			operationId: op,
			records: [sos],
			channel: BEACON,
		})
		await db.update(users).set({ name: 'Claire Martin' }).where(eq(users.id, adminId))
		await admin.alert.acknowledge({ id: deposit?.alertId ?? '' })

		const pending = await waitFor(async () => {
			const list = await c.caller.meshcore.pendingReplies({ operationId: op })
			return list.length === 2 ? list : undefined
		})
		const taken = pending
			.map(itemOf)
			.find((item) => item.type === 'reply' && item.content.kind === 'sosTakenInCharge')
		expect(taken).toMatchObject({ content: { takenBy: 'Claire Martin' } })
		const [author] = await db.select({ name: users.name }).from(users).where(eq(users.id, a.userId))
		for (const reply of pending) {
			const text = new TextDecoder().decode(base64UrlDecode(reply) ?? new Uint8Array())
			for (const name of [author?.name, a.asset.name]) expect(text).not.toContain(name)
		}
	})

	it('answers a message to an Équipe with one reply per person reachable by radio', async () => {
		const setup = await setUpRelay()
		const { operation, admin, team, a, b, c } = setup
		const op = operation.id
		await admin.asset.update({ id: b.asset.id, teamId: team.id })
		await admin.asset.update({ id: c.asset.id, teamId: team.id })
		await heardByBeacon(setup, a)
		await heardByBeacon(setup, b)
		// C is in the Équipe too, but nothing of hers came by beacon.

		const message = await admin.message.send({
			operationId: op,
			targetType: 'team',
			targetTeamId: team.id,
			text: 'Restez au refuge, on monte.',
		})
		const rows = await waitFor(async () => {
			const list = await repliesOf(op)
			return list.length === 2 ? list : undefined
		})
		expect(rows.map((row) => row.recipientUserId).sort()).toEqual([a.userId, b.userId].sort())
		for (const row of rows) {
			const item = itemOf(row.bytes)
			expect(item).toMatchObject({
				content: { kind: 'message', text: 'Restez au refuge, on monte.' },
			})
			const key = smsRecordKey(op, row.recipientUserId)
			expect(verifyReplyItem(item, op, row.recipientUserId, key)).toBe(true)
		}

		// « Remis » only after the acknowledgement, and only for whoever sent it.
		const deliveries = () => admin.meshcore.messageDeliveries({ messageId: message.id })
		expect((await deliveries()).every((entry) => entry.deliveredAt === null)).toBe(true)
		const ofA = rows.find((row) => row.recipientUserId === a.userId)
		if (!ofA) throw new Error('no reply for A')
		// Signed by B for A: refused. Signed by A: her reply leaves the list.
		expect(await ack(setup, ofA.number, b.userId, a.userId)).toEqual(['badSignature'])
		expect(await ack(setup, ofA.number, a.userId)).toEqual(['acknowledged'])
		const delivered = await deliveries()
		expect(delivered.find((entry) => entry.userId === a.userId)?.deliveredAt).toBeInstanceOf(Date)
		expect(delivered.find((entry) => entry.userId === b.userId)?.deliveredAt).toBeNull()
		const pending = await c.caller.meshcore.pendingReplies({ operationId: op })
		expect(pending).toEqual([rows.find((row) => row.recipientUserId === b.userId)?.bytes])
		await expect(b.caller.meshcore.messageDeliveries({ messageId: message.id })).rejects.toThrow()
	})

	it('stops offering a reply once its recipient has internet again, or after 12 hours', async () => {
		const setup = await setUpRelay()
		const { operation, admin, a, b, c } = setup
		const op = operation.id
		await heardByBeacon(setup, a)
		await heardByBeacon(setup, b)
		await admin.message.send({ operationId: op, targetType: 'operation', text: 'Point à 18 h.' })
		await waitFor(async () => ((await repliesOf(op)).length === 2 ? true : undefined))

		await db.insert(logEntries).values({
			id: generateId(),
			operationId: op,
			authorId: a.userId,
			kind: 'system',
			content: 'Battement',
			visibility: 'OPERATION',
			code: 'FIELD_DEVICE_HEARTBEAT',
		})
		const ofB = (await repliesOf(op)).find((row) => row.recipientUserId === b.userId)
		expect(await c.caller.meshcore.pendingReplies({ operationId: op })).toEqual([ofB?.bytes])

		await db.update(meshcoreReplies).set({ expiresAt: new Date(Date.now() - 1000) })
		expect(await c.caller.meshcore.pendingReplies({ operationId: op })).toEqual([])
	})

	it('writes no reply for a person the server heard nothing from by beacon', async () => {
		const setup = await setUpRelay()
		const { operation, admin } = setup
		await admin.message.send({
			operationId: operation.id,
			targetType: 'operation',
			text: 'Bonjour',
		})
		await new Promise((resolve) => setTimeout(resolve, 300))
		expect(await repliesOf(operation.id)).toEqual([])
	})
})
