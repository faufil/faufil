// « Naviguer vers le point suivant » goes through the outbox, so it works
// without network. The entry's `id` is the future Dépêche's id, fixed on the phone: a resend is
// the same Dépêche, and the arrival queued after it names it. `fromDispatchId` is the Dépêche
// the crew was leaving: the server reads in it whether the Tournée moved on without the phone.
import { TOUR_GESTURE_ABANDONED } from '@faufil/domain'

import type { OutboxTrpcClient } from './outbox-send'
import type { OutboxEntry, OutboxEntryBase } from './poi-outbox'
import { classifySendFailure } from './poi-outbox-drain'
import { readPoiOutbox, writePoiOutbox } from './poi-outbox-store'

export interface TourAdvanceEntry extends OutboxEntryBase {
	kind: 'tour-advance'
	assetId: string
	poiId: string
	fromDispatchId?: string
}

// The Dépêche an entry acts on, or leaves for a `tour-advance`.
function dispatchOf(entry: OutboxEntry): string | undefined {
	if (entry.kind === 'tour-advance') return entry.fromDispatchId
	if (
		entry.kind === 'poi-mark-arrived' ||
		entry.kind === 'poi-acknowledge' ||
		entry.kind === 'poi-unassign'
	) {
		return entry.poiAssignmentId
	}
	return undefined
}

// The server answered with a Dépêche of its own (it had already made the passage): what
// followed in the queue under the phone's id now names the server's.
export function renameDispatch(
	entries: readonly OutboxEntry[],
	from: string,
	to: string,
): OutboxEntry[] {
	return entries.map((entry) => {
		if (dispatchOf(entry) !== from) return entry
		return entry.kind === 'tour-advance'
			? { ...entry, fromDispatchId: to }
			: { ...entry, poiAssignmentId: to }
	})
}

// The gesture was abandoned: the Dépêche it would have made never existed, and neither do the
// arrivals and next gestures that followed it. Waiting entries only: one in flight is left be.
export function dropAbandoned(entries: readonly OutboxEntry[], dispatchId: string): OutboxEntry[] {
	const gone = new Set([dispatchId])
	const dropped = new Set<string>()
	for (const entry of [...entries].sort((a, b) => a.createdAt - b.createdAt)) {
		const on = dispatchOf(entry)
		if (!on || !gone.has(on) || entry.status !== 'pending') continue
		dropped.add(entry.id)
		if (entry.kind === 'tour-advance') gone.add(entry.id)
	}
	return entries.filter((entry) => !dropped.has(entry.id))
}

const abandonListeners = new Set<() => void>()
// One « Tournée mise à jour » for a queue that comes back, not one per gesture set aside.
const ABANDON_NOTICE_WINDOW_MS = 5_000
let lastAbandonNoticeAt = Number.NEGATIVE_INFINITY

// The map says « Tournée mise à jour » once when the server's Tournée replaces the phone's.
export function onTourGestureAbandoned(listener: () => void): () => void {
	abandonListeners.add(listener)
	return () => abandonListeners.delete(listener)
}

function isAbandoned(error: unknown): boolean {
	const candidate = error as { message?: unknown; data?: { code?: unknown } | null } | null
	return candidate?.data?.code === 'CONFLICT' && candidate.message === TOUR_GESTURE_ABANDONED
}

// Sends the gesture, then settles what waits behind it in the queue. An abandoned gesture
// counts as sent: retrying could not change the answer, and the crew is told the Tournée moved.
export async function sendTourAdvance(
	trpcClient: OutboxTrpcClient,
	entry: TourAdvanceEntry,
): Promise<void> {
	try {
		const row = await trpcClient.tour.advance.mutate({
			assetId: entry.assetId,
			id: entry.id,
			poiId: entry.poiId,
			fromDispatchId: entry.fromDispatchId,
			startedAt: new Date(entry.createdAt), // when the crew made the gesture
		})
		if (row.id !== entry.id) await writePoiOutbox(renameDispatch(readPoiOutbox(), entry.id, row.id))
	} catch (error) {
		const refused = !isAbandoned(error) && classifySendFailure(error).kind !== 'retry'
		// Refused (Pause, closed Operation): what waits behind it fails with it, as one refusal.
		if (refused) await writePoiOutbox(dropAbandoned(readPoiOutbox(), entry.id))
		if (!isAbandoned(error)) throw error
		await writePoiOutbox(dropAbandoned(readPoiOutbox(), entry.id))
		const now = Date.now()
		if (now - lastAbandonNoticeAt < ABANDON_NOTICE_WINDOW_MS) return
		lastAbandonNoticeAt = now
		for (const listener of abandonListeners) listener()
	}
}
