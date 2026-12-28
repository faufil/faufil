import { useCallback } from 'react'

import {
	type OutboxEntry,
	enqueueEntry,
	markRetryable,
	markSending,
	markSent,
} from '../lib/poi-outbox'
import { readPoiOutbox } from '../lib/poi-outbox-store'

// The three-part protocol a direct-send attempt registers itself under, so a
// concurrent one sees it via `hasOutstandingEntries`/`isSendInFlight` and defers instead of
// racing it: the bug this closes is that a fast path bypassing the queue entirely leaves no
// trace for a second one made moments later (still awaiting the first's response) to see,
// so both take the direct path and reach the server in whatever order their responses
// happen to arrive in — not the order they were made in. `useFieldOutbox.submit`'s own fast
// path and `usePoiCreationSubmission`'s bespoke pipeline (predates the outbox, keeps its own
// direct `mutate` call) both share this rather than each reimplementing it with a second,
// unsynchronised guard.
export interface OutboxFastPathRegistry {
	// Puts `entry` in the queue as `sending` *before* the request goes out.
	registerSending: (entry: OutboxEntry) => Promise<{ accepted: boolean }>
	// A true success, or a refusal the caller shows its own UI for — both end this entry's
	// life in the queue the same way the fast path always has: with no trace left behind.
	// Also wakes the drain loop: it defers to a `sending` entry it did not mark itself (see
	// `isSendInFlight`, poi-outbox.ts), so anything that queued up behind this one while it
	// was in flight needs this nudge to go out.
	discardSending: (id: string) => Promise<void>
	// A transport failure despite believing there was coverage — leaves it queued, pending,
	// for the drain loop to pick up exactly like any other retryable entry.
	retrySending: (id: string) => Promise<void>
}

export function useOutboxFastPathRegistry(
	commit: (next: OutboxEntry[]) => Promise<void>,
	drain: () => Promise<void>,
): OutboxFastPathRegistry {
	const registerSending = useCallback(
		async (entry: OutboxEntry) => {
			const result = enqueueEntry(readPoiOutbox(), entry)
			if (!result.accepted) return { accepted: false }
			await commit(markSending(result.entries, entry.id))
			return { accepted: true }
		},
		[commit],
	)

	const discardSending = useCallback(
		async (id: string) => {
			await commit(markSent(readPoiOutbox(), id))
			void drain()
		},
		[commit, drain],
	)

	const retrySending = useCallback(
		async (id: string) => {
			await commit(markRetryable(readPoiOutbox(), id))
			void drain()
		},
		[commit, drain],
	)

	return { registerSending, discardSending, retrySending }
}
