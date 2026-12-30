import {
	deriveSmsRecordKey,
	encodeSmsRecord,
	smsSosAttemptShortId,
	utf8Encode,
} from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { PACKET_MAX_BYTES, parsePacket } from './packet'
import {
	REPLY_TEXT_MAX_BYTES,
	buildReplyPacket,
	decodeReplyItem,
	encodeReply,
	encodeReplyAck,
	fitReplyText,
	parseReplyPacket,
	verifyReplyItem,
} from './reply'

const OPERATION = '6f1d0c0e-6a55-4b8f-9d0a-0d3c1d5f7a10'
const ALICE = 'user-alice'
const BRUNO = 'user-bruno'
const keyOf = (userId: string) => deriveSmsRecordKey('server-secret', OPERATION, userId)
const at = new Date('2026-12-28T10:00:00Z')
const attempt = smsSosAttemptShortId('attempt-1')

const sosReceived = encodeReply(
	{
		number: 7,
		recipientUserId: ALICE,
		at,
		content: { kind: 'sosReceived', sosAttemptShortId: attempt },
	},
	OPERATION,
	keyOf(ALICE),
)

describe('a reply of the Coordination', () => {
	it('is checked by its recipient and refused with another key', () => {
		const item = decodeReplyItem(sosReceived)
		expect(item).toMatchObject({
			type: 'reply',
			number: 7,
			at,
			content: { kind: 'sosReceived', sosAttemptShortId: attempt },
		})
		if (!item) throw new Error('unreadable')
		expect(verifyReplyItem(item, OPERATION, ALICE, keyOf(ALICE))).toBe(true)
		expect(verifyReplyItem(item, OPERATION, BRUNO, keyOf(BRUNO))).toBe(false)
		// Bruno's key under Alice's name: the signature fails.
		expect(verifyReplyItem(item, OPERATION, ALICE, keyOf(BRUNO))).toBe(false)
		expect(verifyReplyItem(item, 'another-operation', ALICE, keyOf(ALICE))).toBe(false)
	})

	it('is refused once a byte changes', () => {
		const message = encodeReply(
			{
				number: 8,
				recipientUserId: ALICE,
				at,
				content: { kind: 'message', text: 'Restez sur place.' },
			},
			OPERATION,
			keyOf(ALICE),
		)
		const changed = message.slice()
		changed[16] = (changed[16] ?? 0) ^ 0x01 // A letter of the text
		const item = decodeReplyItem(changed)
		if (!item) throw new Error('unreadable')
		expect(verifyReplyItem(item, OPERATION, ALICE, keyOf(ALICE))).toBe(false)
	})

	it('never passes for a record the person signed, nor the other way', () => {
		const record = encodeSmsRecord(
			{ userId: ALICE, assetId: 'asset-a', at, sosAttemptId: 'attempt-1' },
			OPERATION,
			keyOf(ALICE),
		)
		const asReply = decodeReplyItem(record)
		if (asReply) expect(verifyReplyItem(asReply, OPERATION, ALICE, keyOf(ALICE))).toBe(false)
		const packet = buildReplyPacket(OPERATION, [sosReceived]).packet
		expect(parsePacket(packet)).toEqual({ ok: false, reason: 'unknownVersion' })
	})

	it('carries who took the SOS in charge, and no other name nor any coordinate', () => {
		const reply = encodeReply(
			{
				number: 9,
				recipientUserId: ALICE,
				at,
				content: { kind: 'sosTakenInCharge', sosAttemptShortId: attempt, takenBy: 'Claire M.' },
			},
			OPERATION,
			keyOf(ALICE),
		)
		expect(decodeReplyItem(reply)).toMatchObject({
			content: { kind: 'sosTakenInCharge', takenBy: 'Claire M.' },
		})
		// Kind, number, recipient, minutes, attempt, name, signature: nothing else.
		expect(reply.length).toBe(1 + 4 + 4 + 3 + 8 + 1 + utf8Encode('Claire M.').length + 8)
	})

	it('cuts a long message on a character so it fits one packet', () => {
		const text = 'é'.repeat(200)
		expect(utf8Encode(fitReplyText(text, REPLY_TEXT_MAX_BYTES)).length).toBeLessThanOrEqual(
			REPLY_TEXT_MAX_BYTES,
		)
		const reply = encodeReply(
			{ number: 10, recipientUserId: ALICE, at, content: { kind: 'message', text } },
			OPERATION,
			keyOf(ALICE),
		)
		const { packet, left } = buildReplyPacket(OPERATION, [reply])
		expect(left).toEqual([])
		expect(packet.length).toBeLessThanOrEqual(PACKET_MAX_BYTES)
		const item = decodeReplyItem(reply)
		expect(item?.type === 'reply' && item.content.kind === 'message' && item.content.text).toMatch(
			/…$/,
		)
	})
})

describe('the reply packet', () => {
	it('gives each item back with its number, so a reply heard twice is seen as one', () => {
		const ack = encodeReplyAck({ number: 7, recipientUserId: ALICE }, OPERATION, keyOf(ALICE))
		const first = parseReplyPacket(buildReplyPacket(OPERATION, [sosReceived, ack]).packet)
		const second = parseReplyPacket(buildReplyPacket(OPERATION, [sosReceived]).packet)
		if (!first.ok || !second.ok) throw new Error('unreadable')
		expect(first.items.map((item) => item.type)).toEqual(['reply', 'ack'])
		const numbers = new Set(
			[...first.items, ...second.items].filter((i) => i.type === 'reply').map((i) => i.number),
		)
		expect([...numbers]).toEqual([7])
	})

	it('keeps for the next packet what does not fit', () => {
		const long = (number: number) =>
			encodeReply(
				{ number, recipientUserId: ALICE, at, content: { kind: 'message', text: 'x'.repeat(100) } },
				OPERATION,
				keyOf(ALICE),
			)
		const built = buildReplyPacket(OPERATION, [long(1), long(2)])
		expect(built.sent).toHaveLength(1)
		expect(built.left).toHaveLength(1)
	})
})

describe('the acknowledgement', () => {
	it('is short, signed by the recipient and refused under another name', () => {
		const ack = encodeReplyAck({ number: 7, recipientUserId: ALICE }, OPERATION, keyOf(ALICE))
		expect(ack.length).toBe(17)
		const item = decodeReplyItem(ack)
		expect(item).toMatchObject({ type: 'ack', number: 7 })
		if (!item) throw new Error('unreadable')
		expect(verifyReplyItem(item, OPERATION, ALICE, keyOf(ALICE))).toBe(true)
		expect(verifyReplyItem(item, OPERATION, BRUNO, keyOf(BRUNO))).toBe(false)
	})
})
