import { generateId } from '@faufil/domain'

import { requestOutboxDrain } from '../outbox-retry-bus'
import type { OutboxTrpcClient } from '../outbox-send'
import type { OutboxEntryBase } from '../poi-outbox'
import { enqueueEntry } from '../poi-outbox'
import { loadPersistedPoiOutbox, readPoiOutbox, writePoiOutbox } from '../poi-outbox-store'
import { applyDepositResults, nextDepositBatch } from './received-records'
import { loadReceivedRecords, updateReceivedRecords } from './received-records-store'

// The outbox's turn to deposit the records received from teammates. It carries no record:
// they are read from their own store when it goes out, so one entry deposits all of them,
// 30 a call. `sos`: one of them is a SOS, and the entry goes before the rest of the queue.
export interface RecordsDepositEntry extends OutboxEntryBase {
	kind: 'records-deposit'
	sos: boolean
}

export async function queueRecordsDeposit(operationId: string, sos: boolean): Promise<void> {
	await loadPersistedPoiOutbox()
	const entry: RecordsDepositEntry = {
		id: generateId(),
		kind: 'records-deposit',
		operationId,
		sos,
		createdAt: Date.now(),
		status: 'pending',
		attempts: 0,
	}
	await writePoiOutbox(enqueueEntry(readPoiOutbox(), entry).entries)
	requestOutboxDrain()
}

/** Throws on a network failure: what was not deposited yet stays for the next try. */
export async function depositReceivedRecords(
	trpcClient: OutboxTrpcClient,
	operationId: string,
): Promise<void> {
	let previous: string | null = null
	for (;;) {
		const batch = nextDepositBatch(await loadReceivedRecords(), operationId)
		const [first] = batch
		// Nothing left, or the server left the same records untouched: stop rather than loop.
		if (!first || first.key === previous) return
		previous = first.key
		const results = await trpcClient.sms.depositRecords.mutate({
			operationId,
			records: batch.map((entry) => entry.key),
			channel: first.channel,
		})
		await updateReceivedRecords((current) => ({
			records: applyDepositResults(current, batch, results),
			result: undefined,
		}))
	}
}
