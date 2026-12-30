import type { OutboxEntry } from './poi-outbox'

// An SOS waiting in the outbox goes before every other write. Every other
// write keeps the order it was made in (poi-outbox.ts's `nextToSend`).
//
// Jumping the queue has one consequence ordering used to settle on its own: a Pause made
// before the SOS would now reach the server after it, and put the Moyen back in Pause
// once the Alerte is open. The SOS ends the Pause and the Moyen stays
// available; going back to Pause is a new gesture. So once the SOS has landed, a Pause
// still waiting from before it is dropped. A Pause made after the SOS is that new
// gesture and goes out as usual.

// A teammate's SOS received by this phone, waiting to be deposited, goes first too.
const isSos = (entry: OutboxEntry) =>
	entry.kind === 'sos-raise' || (entry.kind === 'records-deposit' && entry.sos)

export function isWaitingSos(entry: OutboxEntry): boolean {
	return isSos(entry) && entry.status !== 'failed'
}

// Whether an SOS is still on its way out (waiting or in flight). The retry scheduler
// reads this to keep its wait short while one is queued.
export function hasWaitingSos(entries: readonly OutboxEntry[]): boolean {
	return entries.some(isWaitingSos)
}

// The entry `nextToSend` returns once the attachment lane and non-pending entries are
// filtered out: the oldest pending SOS, else the oldest pending entry.
export function pickNext(pending: readonly OutboxEntry[]): OutboxEntry | null {
	const byAge = [...pending].sort((a, b) => a.createdAt - b.createdAt)
	return byAge.find(isSos) ?? byAge[0] ?? null
}

// `markSent`, plus: when the entry that reached the server is an SOS, the Pauses still
// pending from before it are dropped (see the header).
export function settleSent(entries: readonly OutboxEntry[], sent: OutboxEntry): OutboxEntry[] {
	return entries.filter(
		(entry) =>
			entry.id !== sent.id &&
			!(
				sent.kind === 'sos-raise' &&
				entry.kind === 'asset-set-status' &&
				entry.pause === true &&
				entry.status === 'pending' &&
				entry.operationId === sent.operationId &&
				entry.createdAt <= sent.createdAt
			),
	)
}
