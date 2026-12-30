// The Coordination's replies to a phone without internet, and that phone's acknowledgement.
// A phone with internet and a beacon fetches them from the server and sends them by radio.
// Packet: version 2 (1) · Opération short id (4) · items, one after the other.
// Reply: kind (1) · number (4) · recipient short id (4) · minutes (3) · [SOS attempt (8)]
//   · [text length (1) + UTF-8] · signature (8).
// Acknowledgement: kind (1) · number (4) · recipient short id (4) · signature (8).
// Both are signed with the recipient's key in the Opération (`deriveSmsRecordKey`): the server
// signs a reply, the recipient signs her acknowledgement, and her phone checks a reply without
// internet. The label in front of the signed bytes keeps a reply from ever passing for a
// record the person wrote, whose signature has none.
import {
	bytesEqual,
	concatBytes,
	decodeSmsText,
	decodeSmsTime,
	encodeSmsText,
	encodeSmsTime,
	hmacSha256,
	readUint,
	smsShortId,
	utf8Encode,
	writeUint,
} from '@faufil/domain'

import { PACKET_MAX_BYTES } from './packet'

export const REPLY_PACKET_VERSION = 2
const HEADER_BYTES = 5
const SIGNATURE_BYTES = 8
const SOS_ATTEMPT_BYTES = 8
const SIGNATURE_LABEL = utf8Encode('faufil/meshcore-reply/v1')

const KIND_CODE = { sosReceived: 0xa1, sosTakenInCharge: 0xa2, message: 0xa3, ack: 0xac } as const
export type ReplyKind = Exclude<keyof typeof KIND_CODE, 'ack'>

export type ReplyContent =
	| { kind: 'sosReceived'; sosAttemptShortId: Uint8Array }
	| { kind: 'sosTakenInCharge'; sosAttemptShortId: Uint8Array; takenBy: string }
	| { kind: 'message'; text: string }

export interface ReplyInput {
	/** Kept by the reply wherever it goes: a phone shows a number once. */
	number: number
	recipientUserId: string
	at: Date
	content: ReplyContent
}

interface ItemBase {
	number: number
	recipientShortId: Uint8Array
	signature: Uint8Array
	/** The item as received, signature included. */
	bytes: Uint8Array
}
export type Reply = ItemBase & { type: 'reply'; at: Date; content: ReplyContent }
export type ReplyAck = ItemBase & { type: 'ack' }
export type ReplyItem = Reply | ReplyAck

// What a reply takes besides its text, so a message reply fits one packet alone.
const MESSAGE_OVERHEAD = 1 + 4 + 4 + 3 + 1 + SIGNATURE_BYTES
export const REPLY_TEXT_MAX_BYTES = PACKET_MAX_BYTES - HEADER_BYTES - MESSAGE_OVERHEAD
/** The name in « pris en charge par » stays short: the SOS attempt takes room too. */
export const REPLY_NAME_MAX_BYTES = 40

/** The text cut on a character so it fits `maxBytes` in UTF-8, with « … » when cut. */
export function fitReplyText(text: string, maxBytes: number): string {
	const trimmed = text.trim()
	if (utf8Encode(trimmed).length <= maxBytes) return trimmed
	const characters = Array.from(trimmed)
	while (
		characters.length > 0 &&
		utf8Encode(`${characters.join('').trimEnd()}…`).length > maxBytes
	) {
		characters.pop()
	}
	return `${characters.join('').trimEnd()}…`
}

function sign(key: Uint8Array, operationId: string, unsigned: Uint8Array): Uint8Array {
	const signed = concatBytes(SIGNATURE_LABEL, smsShortId(operationId), unsigned)
	return hmacSha256(key, signed).slice(0, SIGNATURE_BYTES)
}

function head(kind: keyof typeof KIND_CODE, number: number, recipientUserId: string) {
	return concatBytes(
		Uint8Array.of(KIND_CODE[kind]),
		writeUint(number, 4),
		smsShortId(recipientUserId),
	)
}

function contentBytes(content: ReplyContent): Uint8Array {
	switch (content.kind) {
		case 'sosReceived':
			return content.sosAttemptShortId
		case 'sosTakenInCharge':
			return concatBytes(
				content.sosAttemptShortId,
				encodeSmsText(fitReplyText(content.takenBy, REPLY_NAME_MAX_BYTES)),
			)
		case 'message':
			return encodeSmsText(fitReplyText(content.text, REPLY_TEXT_MAX_BYTES))
	}
}

/** Builds and signs a reply with the recipient's key. A text too long is cut to fit. */
export function encodeReply(input: ReplyInput, operationId: string, key: Uint8Array): Uint8Array {
	const { content } = input
	if (content.kind !== 'message' && content.sosAttemptShortId.length !== SOS_ATTEMPT_BYTES) {
		throw new RangeError('A SOS attempt short id has 8 bytes')
	}
	const unsigned = concatBytes(
		head(content.kind, input.number, input.recipientUserId),
		encodeSmsTime(input.at),
		contentBytes(content),
	)
	return concatBytes(unsigned, sign(key, operationId, unsigned))
}

/** The recipient's acknowledgement of a reply, signed with her own key. */
export function encodeReplyAck(
	ack: { number: number; recipientUserId: string },
	operationId: string,
	key: Uint8Array,
): Uint8Array {
	const unsigned = head('ack', ack.number, ack.recipientUserId)
	return concatBytes(unsigned, sign(key, operationId, unsigned))
}

function readContent(
	kind: ReplyKind,
	bytes: Uint8Array,
	offset: number,
): { content: ReplyContent; end: number } | null {
	if (kind === 'message') {
		const text = decodeSmsText(bytes, offset)
		return text && text.text !== '' ? { content: { kind, text: text.text }, end: text.end } : null
	}
	const end = offset + SOS_ATTEMPT_BYTES
	if (end > bytes.length) return null
	const sosAttemptShortId = bytes.slice(offset, end)
	if (kind === 'sosReceived') return { content: { kind, sosAttemptShortId }, end }
	const name = decodeSmsText(bytes, end)
	if (!name || name.text === '') return null
	return { content: { kind, sosAttemptShortId, takenBy: name.text }, end: name.end }
}

const KIND_OF_CODE = new Map<number, keyof typeof KIND_CODE>(
	Object.entries(KIND_CODE).map(([kind, code]) => [code, kind as keyof typeof KIND_CODE]),
)

/** Reads one reply or acknowledgement from `offset`. Null when the bytes cannot be one. */
export function readReplyItemAt(
	bytes: Uint8Array,
	offset: number,
): { item: ReplyItem; end: number } | null {
	const kind = KIND_OF_CODE.get(bytes[offset] ?? -1)
	if (!kind || offset + 9 > bytes.length) return null
	const number = readUint(bytes, offset + 1, 4)
	const recipientShortId = bytes.slice(offset + 5, offset + 9)
	let cursor = offset + 9
	let reply: { at: Date; content: ReplyContent } | null = null
	if (kind !== 'ack') {
		if (cursor + 3 > bytes.length) return null
		const at = decodeSmsTime(bytes, cursor)
		const read = readContent(kind, bytes, cursor + 3)
		if (!read) return null
		reply = { at, content: read.content }
		cursor = read.end
	}
	const end = cursor + SIGNATURE_BYTES
	if (end > bytes.length) return null
	const base = {
		number,
		recipientShortId,
		signature: bytes.slice(cursor, end),
		bytes: bytes.slice(offset, end),
	}
	return { item: reply ? { type: 'reply', ...base, ...reply } : { type: 'ack', ...base }, end }
}

/** One item exactly, as the server receives it; null when it is not one. */
export function decodeReplyItem(bytes: Uint8Array): ReplyItem | null {
	const read = readReplyItemAt(bytes, 0)
	return read && read.end === bytes.length ? read.item : null
}

/** Checks an item against the recipient's key, and that it names her. */
export function verifyReplyItem(
	item: ReplyItem,
	operationId: string,
	recipientUserId: string,
	key: Uint8Array,
): boolean {
	if (!bytesEqual(item.recipientShortId, smsShortId(recipientUserId))) return false
	const unsigned = item.bytes.slice(0, -SIGNATURE_BYTES)
	return bytesEqual(sign(key, operationId, unsigned), item.signature)
}

/** Fills one packet in the order given; what does not fit waits for the next one. */
export function buildReplyPacket(
	operationId: string,
	items: readonly Uint8Array[],
): { packet: Uint8Array; sent: Uint8Array[]; left: Uint8Array[] } {
	const sent: Uint8Array[] = []
	const left: Uint8Array[] = []
	let size = HEADER_BYTES
	for (const item of items) {
		if (size + item.length > PACKET_MAX_BYTES) {
			left.push(item)
			continue
		}
		sent.push(item)
		size += item.length
	}
	const header = concatBytes(Uint8Array.of(REPLY_PACKET_VERSION), smsShortId(operationId))
	return { packet: concatBytes(header, ...sent), sent, left }
}

export type ParsedReplyPacket =
	| { ok: true; operationShortId: Uint8Array; items: ReplyItem[] }
	| { ok: false; reason: 'unknownVersion' | 'corrupt' }

/** The whole items of a reply packet; reading stops at the first damaged one. */
export function parseReplyPacket(packet: Uint8Array): ParsedReplyPacket {
	if (packet.length < HEADER_BYTES) return { ok: false, reason: 'corrupt' }
	if (packet[0] !== REPLY_PACKET_VERSION) return { ok: false, reason: 'unknownVersion' }
	const items: ReplyItem[] = []
	let offset = HEADER_BYTES
	while (offset < packet.length) {
		const read = readReplyItemAt(packet, offset)
		if (!read) break
		items.push(read.item)
		offset = read.end
	}
	return { ok: true, operationShortId: packet.slice(1, HEADER_BYTES), items }
}
