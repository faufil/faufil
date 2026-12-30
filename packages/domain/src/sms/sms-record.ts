// A record (the « fiche » of CONTEXT.md) of an SMS link, and the `/s#` link that carries
// one or more of them. Layout of a record, in bytes:
//   user short id (4) · asset short id (4) · minutes (3) · flags (1 or 2, record-flags.ts)
//   · [position (7)] · [status short id (2)] · [SOS attempt short id (8)]
//   · [message length (1) + UTF-8] · signature (8)
// Signature: HMAC-SHA-256 truncated to 8 bytes, over the Operation short id and the record.
// The key is the user's key for the Operation, derived by the server (`deriveSmsRecordKey`).
import type { GeoPoint } from '../geo'
import { bytesEqual, concatBytes } from './bytes'
import {
	decodeSmsLatLon,
	decodeSmsText,
	decodeSmsTime,
	encodeSmsLatLon,
	encodeSmsText,
	encodeSmsTime,
} from './link-fields'
import {
	type SmsLinkError,
	decodeSmsLink,
	encodeSmsLink,
	isFrameEnd,
	smsShortId,
} from './link-frame'
import { RECORD_STATUS_ID_BYTES, decodeRecordFlags, encodeRecordFlags } from './record-flags'
import { hmacSha256 } from './sha256'

export const SMS_SIGNATURE_BYTES = 8
const SOS_ATTEMPT_BYTES = 8
// Offsets inside a record, as in the layout above.
const ASSET_OFFSET = 4
const TIME_OFFSET = 8
const FLAGS_OFFSET = 11
const POSITION_BYTES = 7
const MIN_RECORD_BYTES = FLAGS_OFFSET + 1 + SMS_SIGNATURE_BYTES

export interface SmsRecordPosition extends GeoPoint {
	/** Null when the accuracy is unknown or over 406 m. */
	accuracyMeters: number | null
}

export interface SmsRecordInput {
	userId: string
	assetId: string
	/** Capture time of the position, or the time the message was written. */
	at: Date
	position?: SmsRecordPosition
	/** Set for a SOS: the attempt id that the queue also keeps. */
	sosAttemptId?: string
	/** The Moyen's status chosen at `at`: the record is then of version 2. */
	statusId?: string
	message?: string
}

export interface SmsRecord {
	userShortId: Uint8Array
	assetShortId: Uint8Array
	at: Date
	position: SmsRecordPosition | null
	statusShortId: Uint8Array | null
	sosAttemptShortId: Uint8Array | null
	message: string | null
	signature: Uint8Array
	/** The record as received, signature included: what a relay puts back in its own link. */
	bytes: Uint8Array
}

// Accuracy on 5 bits: 0-15 m by the metre, then 16 × 2^(k/3) up to 406 m; 31 means unknown.
const ACCURACY_UNKNOWN = 31
const accuracyOfCode = (code: number) =>
	code < 16 ? code : Math.round(16 * 2 ** ((code - 16) / 3))

/** The smallest code whose accuracy is not better than the real one. */
export function smsAccuracyCode(accuracyMeters: number | null): number {
	if (accuracyMeters === null || !Number.isFinite(accuracyMeters) || accuracyMeters < 0) {
		return ACCURACY_UNKNOWN
	}
	for (let code = 0; code < ACCURACY_UNKNOWN; code++) {
		if (accuracyOfCode(code) >= accuracyMeters) return code
	}
	return ACCURACY_UNKNOWN
}

export function smsSosAttemptShortId(attemptId: string): Uint8Array {
	return smsShortId(attemptId, SOS_ATTEMPT_BYTES)
}

function signature(
	key: Uint8Array,
	operationShortId: Uint8Array,
	unsigned: Uint8Array,
): Uint8Array {
	return hmacSha256(key, concatBytes(operationShortId, unsigned)).slice(0, SMS_SIGNATURE_BYTES)
}

/** Builds and signs a record. Throws RangeError for a time, position or message out of range. */
export function encodeSmsRecord(
	input: SmsRecordInput,
	operationId: string,
	key: Uint8Array,
): Uint8Array {
	const message = input.message ?? ''
	const flags = encodeRecordFlags({
		message: message !== '',
		sos: input.sosAttemptId !== undefined,
		position: input.position !== undefined,
		status: input.statusId !== undefined,
		accuracyCode: input.position ? smsAccuracyCode(input.position.accuracyMeters) : 0,
	})
	const none = new Uint8Array()
	const unsigned = concatBytes(
		smsShortId(input.userId),
		smsShortId(input.assetId),
		encodeSmsTime(input.at),
		flags,
		input.position ? encodeSmsLatLon(input.position) : none,
		input.statusId !== undefined ? smsShortId(input.statusId, RECORD_STATUS_ID_BYTES) : none,
		input.sosAttemptId !== undefined ? smsSosAttemptShortId(input.sosAttemptId) : none,
		message !== '' ? encodeSmsText(message) : new Uint8Array(),
	)
	return concatBytes(unsigned, signature(key, smsShortId(operationId), unsigned))
}

/** Reads one record from `offset`. Null when the bytes cannot be a record. */
export function readSmsRecordAt(
	payload: Uint8Array,
	offset: number,
): { record: SmsRecord; end: number } | null {
	if (payload.length - offset < MIN_RECORD_BYTES) return null
	const flags = decodeRecordFlags(payload, offset + FLAGS_OFFSET)
	if (!flags) return null
	let cursor = offset + FLAGS_OFFSET + flags.bytes
	let position: SmsRecordPosition | null = null
	if (flags.position) {
		const latLon = decodeSmsLatLon(payload, cursor)
		if (!latLon) return null
		const code = flags.accuracyCode
		position = {
			...latLon,
			accuracyMeters: code === ACCURACY_UNKNOWN ? null : accuracyOfCode(code),
		}
		cursor += POSITION_BYTES
	}
	const take = (length: number) => {
		cursor += length
		return payload.slice(cursor - length, cursor)
	}
	const statusShortId = flags.status ? take(RECORD_STATUS_ID_BYTES) : null
	const sosAttemptShortId = flags.sos ? take(SOS_ATTEMPT_BYTES) : null
	let message: string | null = null
	if (flags.message) {
		const text = decodeSmsText(payload, cursor)
		if (!text || text.text === '') return null
		message = text.text
		cursor = text.end
	}
	const end = cursor + SMS_SIGNATURE_BYTES
	if (end > payload.length) return null
	const record: SmsRecord = {
		userShortId: payload.slice(offset, offset + ASSET_OFFSET),
		assetShortId: payload.slice(offset + ASSET_OFFSET, offset + TIME_OFFSET),
		at: decodeSmsTime(payload, offset + TIME_OFFSET),
		position,
		statusShortId,
		sosAttemptShortId,
		message,
		signature: payload.slice(cursor, end),
		bytes: payload.slice(offset, end),
	}
	return { record, end }
}

/** Checks a record against the key of the user it names, for the given Operation. */
export function verifySmsRecord(record: SmsRecord, operationId: string, key: Uint8Array): boolean {
	const unsigned = record.bytes.slice(0, -SMS_SIGNATURE_BYTES)
	return bytesEqual(signature(key, smsShortId(operationId), unsigned), record.signature)
}

/** The `/s#` link: the Operation short id, then the records as given (own and relayed). */
export function buildSmsRecordsLink(
	operationId: string,
	records: readonly Uint8Array[],
	origin?: string,
): string {
	if (records.length === 0) throw new RangeError('An SMS link needs at least one record')
	return encodeSmsLink('s', concatBytes(smsShortId(operationId), ...records), origin)
}

export type ParsedSmsRecordsLink =
	| { ok: true; operationShortId: Uint8Array; records: SmsRecord[] }
	| { ok: false; reason: SmsLinkError }

export function parseSmsRecordsLink(link: string): ParsedSmsRecordsLink {
	const frame = decodeSmsLink(link)
	if (!frame.ok) return frame
	if (frame.kind !== 's' || frame.payload.length < 4) return { ok: false, reason: 'corrupt' }
	const records: SmsRecord[] = []
	let offset = 4
	while (!isFrameEnd(frame.payload, offset)) {
		const read = readSmsRecordAt(frame.payload, offset)
		if (!read) return { ok: false, reason: 'corrupt' }
		records.push(read.record)
		offset = read.end
	}
	if (records.length === 0) return { ok: false, reason: 'corrupt' }
	return { ok: true, operationShortId: frame.payload.slice(0, 4), records }
}
