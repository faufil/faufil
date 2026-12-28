import { useEffect, useState } from 'react'

import type { OutboxEntry } from '../lib/poi-outbox'
import { useLiaisonState } from './useLiaison'

export const CHECK_IN_PENDING_DELAY_MS = 3_000

// Whether the screen says the Sortie's Check-in is « en attente de réseau ». A refused
// entry (`failed`) is never sent again: it is not waiting for the network. An entry
// in the outbox is not yet waiting either: with coverage it leaves within a second, and the
// mention would be false during that second. It shows after 3 s, or at once when the
// Liaison is already lost.
export function useCheckInPendingShown(entries: OutboxEntry[], outingId: string | null): boolean {
	const queued = entries.some(
		(entry) =>
			entry.kind === 'solo-check-in' &&
			entry.soloOutingId === outingId &&
			entry.status !== 'failed',
	)
	const offline = useLiaisonState(true).status === 'lost'
	const [waited, setWaited] = useState(false)
	useEffect(() => {
		setWaited(false)
		if (!queued) return
		const timer = setTimeout(() => setWaited(true), CHECK_IN_PENDING_DELAY_MS)
		return () => clearTimeout(timer)
	}, [queued])
	return queued && (offline || waited)
}
