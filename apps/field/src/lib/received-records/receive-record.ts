import {
	type RecordChannel,
	base64UrlEncode,
	bytesEqual,
	decodeDepositedSmsRecord,
	smsShortId,
} from '@faufil/domain'

import { loadActiveOperationId } from '../active-operation'
import { queueRecordsDeposit } from './deposit'
import { addReceivedRecord, receivedRecordKey } from './received-records'
import { updateReceivedRecords } from './received-records-store'
import { ringForReceivedSos } from './received-sos'

// The one door for a record (« fiche ») a teammate's phone sent this one, by SMS or by
// beacon: it is kept, shown, and deposited once there is internet. The SMS link and the
// beacon both call it, one record at a time. Nothing here logs the record: no content, no
// coordinates, no signature.

export interface ReceivedRecordInput {
	/** The Operation short id the link or the beacon's channel carries. */
	operationShortId: Uint8Array
	/** One record, signature included. */
	bytes: Uint8Array
	channel: RecordChannel
	receivedAt: Date
}

/**
 * `kept`: new, kept and queued. `duplicate`: already kept, nothing changes. `corrupt`: not
 * one record. `otherOperation`: not the Operation this phone is in, or none.
 */
export type ReceiveOutcome = 'kept' | 'duplicate' | 'corrupt' | 'otherOperation'

export async function receiveRecord(input: ReceivedRecordInput): Promise<ReceiveOutcome> {
	const record = decodeDepositedSmsRecord(base64UrlEncode(input.bytes))
	if (!record) return 'corrupt'
	const operationId = await loadActiveOperationId()
	if (!operationId || !bytesEqual(smsShortId(operationId), input.operationShortId)) {
		return 'otherOperation'
	}
	const entry = {
		key: receivedRecordKey(record),
		operationId,
		channel: input.channel,
		receivedAt: input.receivedAt.getTime(),
		state: 'kept' as const,
	}
	const outcome = await updateReceivedRecords((current) => {
		const added = addReceivedRecord(current, entry, record)
		return { records: added.records, result: added }
	})
	if (!outcome.added) return 'duplicate'
	const sos = record.sosAttemptShortId !== null
	await queueRecordsDeposit(operationId, sos)
	if (outcome.newSos) await ringForReceivedSos(operationId, record, input.channel)
	return 'kept'
}
