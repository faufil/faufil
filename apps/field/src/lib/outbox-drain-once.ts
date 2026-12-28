import { type OutboxTrpcClient, sendOutboxEntry } from './outbox-send'
import { markFailed, markRetryable, markSending, nextToSend } from './poi-outbox'
import { classifySendFailure } from './poi-outbox-drain'
import { loadPersistedPoiOutbox, readPoiOutbox, writePoiOutbox } from './poi-outbox-store'
import { settleSent } from './sos-priority'

export interface DrainOutboxOnceResult {
	drained: number
	remaining: number
}

// A best-effort drain used on a departure path (sign-out), NOT the live drain
// loop (useFieldOutbox.ts's `drain`, which keeps retrying and reacts to connectivity —
// and only runs while MainTabs is mounted, i.e. inside an active Operation). This tries
// each queued entry once, in order (an SOS first), then stops on the first
// transport failure: the session is about to end, and marching through the rest would
// burn every entry's attempt against a link that is not there. A refusal (give-up) does
// not stop the loop: it marks that one entry `failed` and keeps draining what can go.
//
// Exists so a sign-out reached from *any* screen, with or without a live
// `useFieldOutbox()` instance, still gets a chance to flush the outbox while the
// session is still valid, the same window `signOutWithDeregister` already exploits for
// `device.deregister`. Reuses `sendOutboxEntry` (outbox-send.ts) rather than
// reimplementing per-kind requests, so this and the live drain loop can never drift into
// sending a kind differently.
export async function drainOutboxOnce(
	trpcClient: OutboxTrpcClient,
): Promise<DrainOutboxOnceResult> {
	await loadPersistedPoiOutbox()
	let drained = 0
	let entry = nextToSend(readPoiOutbox())
	while (entry) {
		await writePoiOutbox(markSending(readPoiOutbox(), entry.id))
		try {
			await sendOutboxEntry(trpcClient, entry)
			await writePoiOutbox(settleSent(readPoiOutbox(), entry))
			drained += 1
		} catch (error) {
			const verdict = classifySendFailure(error)
			if (verdict.kind === 'retry') {
				await writePoiOutbox(markRetryable(readPoiOutbox(), entry.id))
				break
			}
			await writePoiOutbox(markFailed(readPoiOutbox(), entry.id, verdict.messageKey))
		}
		entry = nextToSend(readPoiOutbox())
	}
	return { drained, remaining: readPoiOutbox().length }
}
