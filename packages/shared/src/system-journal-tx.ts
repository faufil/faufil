import { logEntries } from '@faufil/db'
import { generateId } from '@faufil/domain'

import { runInBackground } from './background-task'
import type { Transaction } from './live-organization'
import { type LogSystemEventInput, announceSystemEvent } from './system-journal'
import { systemEventValues } from './system-journal-row'

// The entry written in the caller's transaction, so the change and its trace
// commit together. Call the returned function once the transaction has committed: it
// broadcasts the entry like `logSystemEvent` (a failure there is reported, never thrown).
export async function insertSystemEventTx(
	tx: Transaction,
	input: LogSystemEventInput,
): Promise<() => void> {
	const id = generateId()
	await tx.insert(logEntries).values(systemEventValues(id, input))
	const ids = { operationId: input.operationId }
	return () => {
		void runInBackground('journal.announce-system-event', ids, () => announceSystemEvent(input, id))
	}
}
