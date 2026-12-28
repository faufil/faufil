// Composes the SMS the App Terrain prepares: the user's own record, then
// the records it relays, in at most 3 SMS. Kept in this order: SOS, then the most recent
// positions, then messages. The user's own record is never left out: a message too long for
// it is refused, with the length that would fit.
import { bytesEqual } from './bytes'
import {
	type SmsRecord,
	type SmsRecordInput,
	buildSmsRecordsLink,
	encodeSmsRecord,
} from './sms-record'
import { smsPartCount, toSmsText } from './sms-text'

export const SMS_MAX_PARTS = 3

export interface SmsOwnRecord {
	input: SmsRecordInput
	/** The user's key for the Operation. */
	key: Uint8Array
	/** The plain text for this record, given its message (the message may be shortened). */
	text: (message: string) => string
}

export interface SmsRelayedRecord {
	record: SmsRecord
	/** One line of plain text for this record, such as « + Binome Laval, 15:08 ». */
	line: string
}

export interface ComposeSmsInput {
	operationId: string
	own: SmsOwnRecord
	relayed?: readonly SmsRelayedRecord[]
	maxParts?: number
	origin?: string
}

export type ComposedSms =
	| { ok: true; text: string; parts: number; kept: SmsRelayedRecord[]; dropped: SmsRelayedRecord[] }
	| { ok: false; reason: 'messageTooLong'; maxMessageLength: number }

function rank(record: SmsRecord): number {
	if (record.sosAttemptShortId) return 0
	return record.message === null ? 1 : 2
}

const sameBytes = (a: SmsRecord, b: SmsRecord) => bytesEqual(a.bytes, b.bytes)
const sameUser = (a: SmsRecord, b: SmsRecord) => bytesEqual(a.userShortId, b.userShortId)

/** Priority order; a repeated record, or an older position of the same person, goes last. */
function ordered(relayed: readonly SmsRelayedRecord[]): {
	candidates: SmsRelayedRecord[]
	superseded: SmsRelayedRecord[]
} {
	const sorted = [...relayed].sort(
		(a, b) => rank(a.record) - rank(b.record) || b.record.at.getTime() - a.record.at.getTime(),
	)
	const candidates: SmsRelayedRecord[] = []
	const superseded: SmsRelayedRecord[] = []
	for (const item of sorted) {
		const repeated = candidates.some((kept) => sameBytes(kept.record, item.record))
		const olderPosition =
			rank(item.record) === 1 &&
			candidates.some((kept) => rank(kept.record) === 1 && sameUser(kept.record, item.record))
		if (repeated || olderPosition) superseded.push(item)
		else candidates.push(item)
	}
	return { candidates, superseded }
}

/** The user's own record, encoded, with its plain text. */
interface OwnPart {
	bytes: Uint8Array
	text: string
}

function render(input: ComposeSmsInput, own: OwnPart, kept: SmsRelayedRecord[]): string {
	const link = buildSmsRecordsLink(
		input.operationId,
		[own.bytes, ...kept.map((item) => item.record.bytes)],
		input.origin,
	)
	return `${toSmsText([own.text, ...kept.map((item) => item.line)].join('\n'))}\n\n${link}`
}

/** The own record and its text for a message, or null when the message cannot be encoded. */
function ownPart(input: ComposeSmsInput, message: string): OwnPart | null {
	try {
		const bytes = encodeSmsRecord({ ...input.own.input, message }, input.operationId, input.own.key)
		return { bytes, text: input.own.text(message) }
	} catch (error) {
		if (error instanceof RangeError && message !== '') return null
		throw error
	}
}

function fitsAlone(input: ComposeSmsInput, message: string, maxParts: number): boolean {
	const own = ownPart(input, message)
	return own !== null && smsPartCount(render(input, own, [])) <= maxParts
}

/** Longest start of the message (in characters) that fits on its own. */
function maxMessageLength(input: ComposeSmsInput, message: string, maxParts: number): number {
	const chars = Array.from(message)
	let low = 0
	let high = chars.length
	while (low < high) {
		const mid = Math.ceil((low + high) / 2)
		if (fitsAlone(input, chars.slice(0, mid).join(''), maxParts)) low = mid
		else high = mid - 1
	}
	return low
}

export function composeSms(input: ComposeSmsInput): ComposedSms {
	const maxParts = input.maxParts ?? SMS_MAX_PARTS
	const message = input.own.input.message ?? ''
	const own = ownPart(input, message)
	if (!own || smsPartCount(render(input, own, [])) > maxParts) {
		return {
			ok: false,
			reason: 'messageTooLong',
			maxMessageLength: maxMessageLength(input, message, maxParts),
		}
	}
	const { candidates, superseded } = ordered(input.relayed ?? [])
	const kept: SmsRelayedRecord[] = []
	const dropped: SmsRelayedRecord[] = []
	for (const item of candidates) {
		const fits = smsPartCount(render(input, own, [...kept, item])) <= maxParts
		;(fits ? kept : dropped).push(item)
	}
	const text = render(input, own, kept)
	return { ok: true, text, parts: smsPartCount(text), kept, dropped: [...dropped, ...superseded] }
}
