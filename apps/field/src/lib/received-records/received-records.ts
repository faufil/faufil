import {
	type RecordChannel,
	SMS_DEPOSIT_MAX_RECORDS,
	type SmsDepositRefusal,
	type SmsDepositResult,
	type SmsRecord,
	base64UrlEncode,
	decodeDepositedSmsRecord,
} from '@faufil/domain'

// The records (« fiches ») this phone received from a teammate by SMS or by beacon, kept
// until they are deposited, the Operation closes or 7 days pass. Pure: persistence is in
// received-records-store.ts, the single entry in receive-record.ts.
//
// A record is stored as its own bytes, signature included, and read again on use: a newer
// record layout (the Moyen's status, version 2) is read by the same domain reader, and the
// records already kept on a phone that updates stay readable.

export const RECEIVED_RECORD_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

export interface StoredReceivedRecord {
	/** The record's bytes in base64url: the same record received twice is one entry. */
	key: string
	operationId: string
	channel: RecordChannel
	receivedAt: number
	/** `unverified`: the server refused it. Its message stays, marked « Non vérifié ». */
	state: 'kept' | 'unverified'
}

export interface ReadReceivedRecord extends StoredReceivedRecord {
	record: SmsRecord
}

/** Decodes the stored records, dropping one that cannot be read. */
export function readReceivedRecords(stored: readonly StoredReceivedRecord[]): ReadReceivedRecord[] {
	return stored.flatMap((entry) => {
		const record = decodeDepositedSmsRecord(entry.key)
		return record ? [{ ...entry, record }] : []
	})
}

export function receivedRecordKey(record: SmsRecord): string {
	return base64UrlEncode(record.bytes)
}

const attemptKey = (record: SmsRecord) =>
	record.sosAttemptShortId ? base64UrlEncode(record.sosAttemptShortId) : null

export interface AddOutcome {
	records: StoredReceivedRecord[]
	added: boolean
	/** A SOS attempt this phone had not heard yet: it rings once per attempt. */
	newSos: boolean
}

export function addReceivedRecord(
	stored: readonly StoredReceivedRecord[],
	entry: StoredReceivedRecord,
	record: SmsRecord,
): AddOutcome {
	if (stored.some((candidate) => candidate.key === entry.key)) {
		return { records: [...stored], added: false, newSos: false }
	}
	const attempt = attemptKey(record)
	const known = readReceivedRecords(stored).some(
		(candidate) =>
			candidate.operationId === entry.operationId && attemptKey(candidate.record) === attempt,
	)
	return { records: [...stored, entry], added: true, newSos: attempt !== null && !known }
}

export function purgeExpiredRecords(
	stored: readonly StoredReceivedRecord[],
	now: number,
): StoredReceivedRecord[] {
	return stored.filter((entry) => now - entry.receivedAt < RECEIVED_RECORD_MAX_AGE_MS)
}

export function forgetOperationRecords(
	stored: readonly StoredReceivedRecord[],
	operationId: string,
): StoredReceivedRecord[] {
	return stored.filter((entry) => entry.operationId !== operationId)
}

// The server notes one channel per call, relays included.
const sameChannel = (a: RecordChannel, b: RecordChannel) =>
	a.kind === 'sms' || b.kind === 'sms'
		? a.kind === b.kind
		: a.connectorType === b.connectorType && a.hops === b.hops

/**
 * The next call's records: a SOS first, then the oldest, 30 at most, all received by the
 * same channel since the server notes one channel per call.
 */
export function nextDepositBatch(
	stored: readonly StoredReceivedRecord[],
	operationId: string,
): ReadReceivedRecord[] {
	const waiting = readReceivedRecords(stored)
		.filter((entry) => entry.operationId === operationId && entry.state === 'kept')
		.sort(
			(a, b) =>
				Number(b.record.sosAttemptShortId !== null) - Number(a.record.sosAttemptShortId !== null) ||
				a.receivedAt - b.receivedAt,
		)
	const first = waiting[0]
	if (!first) return []
	return waiting
		.filter((entry) => sameChannel(entry.channel, first.channel))
		.slice(0, SMS_DEPOSIT_MAX_RECORDS)
}

export function hasWaitingRecords(
	stored: readonly StoredReceivedRecord[],
	operationId: string,
	sosOnly = false,
): boolean {
	return readReceivedRecords(stored).some(
		(entry) =>
			entry.operationId === operationId &&
			entry.state === 'kept' &&
			(!sosOnly || entry.record.sosAttemptShortId !== null),
	)
}

/**
 * What a refusal does to the record. `forget`: nothing left to show. `unverified`: it leaves
 * the map and its message stays, marked « Non vérifié ». `closeOperation`: the Operation is
 * closed, every record of it goes.
 */
export const REFUSAL_EFFECTS: Record<
	SmsDepositRefusal,
	'forget' | 'unverified' | 'closeOperation'
> = {
	corrupt: 'forget',
	unknownAuthor: 'unverified',
	unknownAsset: 'unverified',
	unknownStatus: 'unverified',
	badSignature: 'unverified',
	readOnlyRole: 'unverified',
	notAssigned: 'unverified',
	future: 'unverified',
	paused: 'unverified',
	operationClosed: 'closeOperation',
	operationNotStarted: 'unverified',
	repliesDisabled: 'unverified',
}

/** Accepted, known or older: the server has it, the phone lets it go. */
export function applyDepositResults(
	stored: readonly StoredReceivedRecord[],
	batch: readonly StoredReceivedRecord[],
	results: readonly Pick<SmsDepositResult, 'index' | 'status' | 'reason'>[],
): StoredReceivedRecord[] {
	const settled = new Map<string, 'forget' | 'unverified'>()
	let next = [...stored]
	for (const result of results) {
		const entry = batch[result.index]
		if (!entry) continue
		const effect =
			result.status === 'refused' ? REFUSAL_EFFECTS[result.reason ?? 'badSignature'] : 'forget'
		if (effect === 'closeOperation') next = forgetOperationRecords(next, entry.operationId)
		else settled.set(entry.key, effect)
	}
	return next.flatMap((entry) => {
		const effect = settled.get(entry.key)
		if (effect === 'forget') return []
		return effect === 'unverified' ? [{ ...entry, state: 'unverified' as const }] : [entry]
	})
}
