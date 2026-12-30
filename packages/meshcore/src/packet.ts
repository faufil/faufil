// The radio packet: what one message on the Opération's channel carries. The records
// (« fiches ») are those of the SMS links, signed the same way, so a record heard by radio
// and the same record received by SMS are the same bytes and count once on the server.
// Layout: version (1) · Opération short id (4) · whole records, one after the other.
// No CRC: MeshCore checks the packet, and each record carries its own signature.
import {
	SMS_SIGNATURE_BYTES,
	type SmsRecord,
	concatBytes,
	readSmsRecordAt,
	smsShortId,
	utf8Encode,
} from '@faufil/domain'

/** What a MeshCore channel message carries, in bytes. */
export const PACKET_MAX_BYTES = 165
export const PACKET_VERSION = 1
const OPERATION_SHORT_ID_BYTES = 4
const HEADER_BYTES = 1 + OPERATION_SHORT_ID_BYTES

/** What a record is about, for the order in the packet. */
export type PacketRecordKind = 'sos' | 'status' | 'position' | 'message'
const ORDER: Record<PacketRecordKind, number> = { sos: 0, status: 1, position: 2, message: 3 }

export interface PacketRecord {
	kind: PacketRecordKind
	/** A whole signed record, as `encodeSmsRecord` gives it or as it was heard. */
	bytes: Uint8Array
}

export interface BuiltPacket {
	packet: Uint8Array
	/** The records the packet carries, in its order. */
	sent: PacketRecord[]
	/** The records that did not fit, for the next packet. */
	left: PacketRecord[]
}

/**
 * Fills one packet: SOS first, then status, recent position, message. A record that does not
 * fit waits for the next packet, and a smaller one after it may still go.
 */
export function buildPacket(operationId: string, records: readonly PacketRecord[]): BuiltPacket {
	const ordered = [...records].sort((a, b) => ORDER[a.kind] - ORDER[b.kind])
	const sent: PacketRecord[] = []
	const left: PacketRecord[] = []
	let size = HEADER_BYTES
	for (const record of ordered) {
		if (size + record.bytes.length > PACKET_MAX_BYTES) {
			left.push(record)
			continue
		}
		sent.push(record)
		size += record.bytes.length
	}
	const header = concatBytes(
		Uint8Array.of(PACKET_VERSION),
		smsShortId(operationId, OPERATION_SHORT_ID_BYTES),
	)
	return { packet: concatBytes(header, ...sent.map((record) => record.bytes)), sent, left }
}

export type ParsedPacket =
	| {
			ok: true
			operationShortId: Uint8Array
			records: SmsRecord[]
			/** The packet ends inside a record: the whole ones before it are kept. */
			truncated: boolean
	  }
	| { ok: false; reason: 'unknownVersion' | 'corrupt' }

export function parsePacket(packet: Uint8Array): ParsedPacket {
	if (packet.length < HEADER_BYTES) return { ok: false, reason: 'corrupt' }
	if (packet[0] !== PACKET_VERSION) return { ok: false, reason: 'unknownVersion' }
	const records: SmsRecord[] = []
	let offset = HEADER_BYTES
	while (offset < packet.length) {
		const read = readSmsRecordAt(packet, offset)
		if (!read) break
		records.push(read.record)
		offset = read.end
	}
	const operationShortId = packet.slice(1, HEADER_BYTES)
	return { ok: true, operationShortId, records, truncated: offset < packet.length }
}

/** True when the packet was sent on this Opération's channel. */
export function isPacketOfOperation(parsed: ParsedPacket, operationId: string): boolean {
	if (!parsed.ok) return false
	const expected = smsShortId(operationId, OPERATION_SHORT_ID_BYTES)
	return expected.every((byte, index) => parsed.operationShortId[index] === byte)
}

export interface RadioRecordParts {
	position: boolean
	status: boolean
	sos: boolean
}

// Bytes of a record without its message, as in `sms-record.ts` of `@faufil/domain`: user (4),
// Moyen (4), minutes (3), flags (1, 2 with a status), position (7), status (2), SOS (8).
function recordBytesWithoutMessage(parts: RadioRecordParts): number {
	const flags = parts.status ? 2 : 1
	return (
		11 +
		flags +
		(parts.position ? 7 : 0) +
		(parts.status ? 2 : 0) +
		(parts.sos ? 8 : 0) +
		SMS_SIGNATURE_BYTES
	)
}

/**
 * Whether a message fits in one packet, alone with what its record carries. The app refuses
 * a longer one at writing and shows the room left (`remainingBytes`, negative when over).
 */
export function radioMessageRoom(
	text: string,
	parts: RadioRecordParts,
): { fits: boolean; remainingBytes: number } {
	const room = PACKET_MAX_BYTES - HEADER_BYTES - recordBytesWithoutMessage(parts) - 1
	const remainingBytes = room - utf8Encode(text).length
	return { fits: remainingBytes >= 0, remainingBytes }
}
