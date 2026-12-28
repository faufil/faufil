import { generateId } from '@faufil/domain'

import { drainOutboxOnce } from './outbox-drain-once'
import { requestOutboxDrain } from './outbox-retry-bus'
import type { OutboxTrpcClient } from './outbox-send'
import { enqueueEntry } from './poi-outbox'
import { loadPersistedPoiOutbox, readPoiOutbox, writePoiOutbox } from './poi-outbox-store'
import { hasSoloClaim, isSoloAnswerClaimed, peekSoloAnswer, takeSoloAnswer } from './solo-answer'

// A « Tout va bien » no Sortie section will take goes into the outbox from here, and
// is sent from here too when no Operation is open to run the drain loop.
async function deliver(trpcClient: OutboxTrpcClient): Promise<void> {
	await loadPersistedPoiOutbox()
	const answer = await peekSoloAnswer()
	let queued = false
	if (answer?.operationId && !isSoloAnswerClaimed(answer.operationId)) {
		const result = enqueueEntry(readPoiOutbox(), {
			kind: 'solo-check-in',
			id: generateId(),
			operationId: answer.operationId,
			soloOutingId: answer.outingId,
			capturedAt: answer.at,
			createdAt: Date.now(),
			status: 'pending',
			attempts: 0,
		})
		// Always accepted, even on a full outbox; the answer is kept until it is.
		if (result.accepted) {
			await writePoiOutbox(result.entries)
			await takeSoloAnswer(answer.outingId)
			queued = true
		}
	}
	const waiting = readPoiOutbox().some(
		(entry) => entry.kind === 'solo-check-in' && entry.status === 'pending',
	)
	if (!waiting) return
	// An open Operation has its own drain loop: two senders would break the order.
	if (!hasSoloClaim()) await drainOutboxOnce(trpcClient)
	else if (!queued) return
	requestOutboxDrain()
}

// One pass at a time, so the same answer is never queued twice.
let chain: Promise<void> = Promise.resolve()

export function deliverSoloAnswer(trpcClient: OutboxTrpcClient): Promise<void> {
	chain = chain
		.then(() => deliver(trpcClient))
		.catch((error) => {
			console.warn('[solo-outing] could not deliver the answer', error)
		})
	return chain
}
