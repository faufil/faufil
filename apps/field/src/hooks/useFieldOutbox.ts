import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { clearAttachmentRefusals } from '../lib/attachment-no-room'
import { onConnectivityChange, readConnectivity } from '../lib/connectivity'
import type { ConnectivityState } from '../lib/connectivity-state'
import { becameOnline } from '../lib/connectivity-state'
import { invalidateForEntry } from '../lib/outbox-invalidation'
import { onOutboxDrainRequested } from '../lib/outbox-retry-bus'
import { sendOutboxEntry } from '../lib/outbox-send'
import {
	type OutboxEntry,
	cancelEntry,
	dismissFailed,
	enqueueEntry,
	hasOutstandingEntries,
	isSendInFlight,
	markFailed,
	markRetryable,
	markSending,
	nextToSend,
} from '../lib/poi-outbox'
import { classifySendFailure } from '../lib/poi-outbox-drain'
import { loadPersistedPoiOutbox, readPoiOutbox, writePoiOutbox } from '../lib/poi-outbox-store'
import { isAttachmentLaneEntry } from '../lib/queued-attachment'
import { deleteQueuedFiles } from '../lib/queued-attachment-files'
import { hasWaitingSos, settleSent } from '../lib/sos-priority'
import { useTRPC, useTRPCClient } from '../lib/trpc'
import { useAttachmentLane } from './useAttachmentLane'
import { useOutboxFastPathRegistry } from './useOutboxFastPathRegistry'
import { useOutboxRetryScheduler } from './useOutboxRetryScheduler'

// The running part of the outbox: load it, watch the network, send
// one at a time, for every field write point. A message with files has its own lane.
//
// Every rule it applies lives in a pure module (poi-outbox.ts for order/bounding/
// deduplication, poi-outbox-drain.ts for retry-versus-give-up, connectivity-state.ts for
// the transition). What is left here is the sequencing React has to own, and the one
// invariant that cannot be expressed in a pure function: **only one drain loop runs at a
// time**, or the ordering guarantee is lost the moment reconnection and a fresh write
// coincide. That is also why this hook is called exactly once, in MainTabs (the level that
// survives switching tabs, same precedent as `usePositionTracking`) — every screen that
// writes gets the shared instance as a prop rather than calling this hook itself.

export type SubmitOutcome =
	// The fast path: there was coverage, the request landed. `sent` carries nothing extra —
	// the caller reads its own result from the query it invalidated, same as before this
	// ticket's `useMutation`-based call sites did via `onSuccess`.
	| { kind: 'sent' }
	// No coverage, or a transport failure despite believing there was — the write is now in
	// the queue. `accepted: false` means the outbox was full and the write was refused
	// rather than silently dropped; the caller must tell its author on the spot.
	| { kind: 'queued'; accepted: boolean }
	// The server refused it for a reason no retry fixes. Never queued — looping on a
	// permanent refusal would retry forever.
	| { kind: 'gave-up'; messageKey: string }

export interface FieldOutboxApi {
	entries: OutboxEntry[]
	// Returns false when the outbox is full — the caller tells its author on the spot
	// rather than letting the write vanish. Used directly by poi-create's own flow
	// (MapScreen), which classifies its own first attempt itself; every other kind should
	// prefer `submit` below.
	enqueue: (entry: OutboxEntry) => Promise<boolean>
	cancel: (id: string) => Promise<boolean>
	dismiss: (id: string) => Promise<void>
	retry: (id: string) => Promise<void> // « Réessayer » on a refused message with files
	// The vanilla client's mutate, injected here so the whole hook stays substitutable in
	// tests; nothing else in it touches the network.
	drain: () => Promise<void>
	// Try the write now if there is coverage, falling back to the queue exactly the
	// way MapScreen's own poi.create attempt already did by hand (classify the failure,
	// enqueue on transport, give up visibly on a refusal). Generalised here so the other
	// six call sites share one implementation instead of five reimplementing it — and, the
	// part a plain "try mutate, catch, enqueue" pattern gets wrong: offline, react-query's
	// own default `networkMode: 'online'` would leave a direct `mutate()` call paused
	// forever without ever calling back (`isPending`/`isPaused` both true, as seen
	// in the field), so this checks connectivity *first* and skips the direct attempt
	// entirely when there is none, going straight to the queue instead.
	submit: (entry: OutboxEntry) => Promise<SubmitOutcome>
	// The three-part protocol `submit`'s own fast path below is built on, exposed
	// so `usePoiCreationSubmission`'s bespoke pipeline (predates this outbox, keeps its own direct
	// `mutate` call) can share the same bookkeeping instead of reimplementing it with a
	// second, unsynchronised guard. `registerSending` puts the entry in the queue as
	// `sending` *before* the request goes out, so a concurrent `submit`/`registerSending`
	// call sees it via `hasOutstandingEntries` and takes the slow path rather than racing
	// it — the fix for the race a fast path that never touched the queue at all could not
	// otherwise be seen by. `discardSending` drops it again with no trace, for the two
	// outcomes that never left one before this ticket either (a real success, or a refusal
	// the caller shows its own UI for). `retrySending` leaves it queued for the drain loop,
	// for a transport failure despite believing there was coverage.
	registerSending: (entry: OutboxEntry) => Promise<{ accepted: boolean }>
	discardSending: (id: string) => Promise<void>
	retrySending: (id: string) => Promise<void>
}

export function useFieldOutbox(): FieldOutboxApi {
	const trpcClient = useTRPCClient()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [entries, setEntries] = useState<OutboxEntry[]>([])
	// Not state: it must be readable and writable inside the loop without waiting for a
	// re-render, and a second loop starting mid-flight is exactly what breaks ordering.
	const drainingRef = useRef(false)
	const lastConnectivityRef = useRef<ConnectivityState | null>(null)
	const { scheduleRetry, clearRetryTimer, resetAttempts, registerDrain } = useOutboxRetryScheduler()

	const commit = useCallback(async (next: OutboxEntry[]) => {
		setEntries(await writePoiOutbox(next))
	}, [])

	// Every trigger of the ordered loop also wakes the attachment lane (own backoff).
	const { drainLane, resetLaneBackoff } = useAttachmentLane(commit)

	const drain = useCallback(async () => {
		drainLane()
		if (drainingRef.current) return
		drainingRef.current = true
		try {
			// Re-read from the store on every iteration: a write made meanwhile goes in its turn.
			let entry = nextToSend(readPoiOutbox())
			// `entry` is a real candidate (`nextToSend` never returns a `sending`
			// one), but a `sending` entry elsewhere in the queue means the fast path
			// (`submit`/`registerSending`) is still awaiting its own response: starting
			// this send now would race it. `discardSending`/`retrySending` re-drive this
			// loop once that resolves, so stopping here loses nothing.
			if (entry && isSendInFlight(readPoiOutbox())) return
			while (entry) {
				await commit(markSending(readPoiOutbox(), entry.id))
				try {
					await sendOutboxEntry(trpcClient, entry)
					invalidateForEntry(queryClient, trpc, entry)
					await commit(settleSent(readPoiOutbox(), entry)) // And the Pauses an SOS overtook
					// Forward progress — the backoff this entry (or an earlier one) may have
					// armed no longer applies to whatever is left.
					resetAttempts()
					clearRetryTimer()
				} catch (error) {
					const verdict = classifySendFailure(error)
					if (verdict.kind === 'retry') {
						// Stop the whole loop, every pending entry: the link is down, and
						// marching through the rest would burn every entry's attempt against
						// a network that is not there — and reorder them on the way.
						await commit(markRetryable(readPoiOutbox(), entry.id))
						// A connectivity transition is no longer the only way this
						// loop wakes up again: a server that is unreachable while the
						// transport itself stays "online" (the case seen in the field
						// on 11/08) fires no such transition at all, so the loop must
						// reschedule itself. Sooner while an SOS waits.
						scheduleRetry(hasWaitingSos(readPoiOutbox()))
						return
					}
					await commit(markFailed(readPoiOutbox(), entry.id, verdict.messageKey))
				}
				entry = nextToSend(readPoiOutbox())
			}
			// Queue drained (or nothing was pending to begin with) — no retry left to wait
			// for.
			resetAttempts()
			clearRetryTimer()
		} finally {
			drainingRef.current = false
		}
	}, [
		commit,
		drainLane,
		trpcClient,
		queryClient,
		trpc,
		scheduleRetry,
		clearRetryTimer,
		resetAttempts,
	])

	useEffect(() => {
		registerDrain(drain)
	}, [drain, registerDrain])

	// Load once per process lifetime, then try immediately: a launch with coverage and a
	// full outbox should not wait for the network to drop and come back.
	useEffect(() => {
		let cancelled = false
		void loadPersistedPoiOutbox().then(async (loaded) => {
			if (cancelled) return
			setEntries(loaded)
			const state = await readConnectivity()
			lastConnectivityRef.current = state
			if (state.online) void drain()
		})
		return () => {
			cancelled = true
		}
	}, [drain])

	// The ticket's own distinction: the app reacts to connectivity *returning*, rather
	// than only retrying after a failed send.
	useEffect(() => {
		return onConnectivityChange((state) => {
			const transitioned = becameOnline(lastConnectivityRef.current, state)
			lastConnectivityRef.current = state
			if (transitioned) {
				// A fresh signal deserves a fresh attempt, not the tail of whatever backoff
				// a previous, unrelated stretch of unreachability had climbed to.
				resetAttempts()
				clearRetryTimer()
				resetLaneBackoff()
				void drain()
			}
		})
	}, [drain, clearRetryTimer, resetAttempts, resetLaneBackoff])

	// The Liaison banner's tap (RootNavigator, above MainTabs) asking this loop
	// to try now rather than wait out its own backoff.
	useEffect(() => {
		return onOutboxDrainRequested(() => {
			resetAttempts()
			clearRetryTimer()
			resetLaneBackoff()
			void drain()
		})
	}, [drain, clearRetryTimer, resetAttempts, resetLaneBackoff])

	const enqueue = useCallback(
		async (entry: OutboxEntry) => {
			const result = enqueueEntry(readPoiOutbox(), entry)
			await commit(result.entries)
			if (!result.accepted) return false
			void drain()
			return true
		},
		[commit, drain],
	)

	const cancel = useCallback(
		async (id: string) => {
			const result = cancelEntry(readPoiOutbox(), id)
			await commit(result.entries)
			return result.cancelled
		},
		[commit],
	)

	const dismiss = useCallback(
		async (id: string) => {
			const entry = readPoiOutbox().find((candidate) => candidate.id === id)
			await commit(dismissFailed(readPoiOutbox(), id))
			if (entry && isAttachmentLaneEntry(entry)) await deleteQueuedFiles(entry.attachments)
		},
		[commit],
	)

	const retry = useCallback(
		async (id: string) => {
			await commit(clearAttachmentRefusals(markRetryable(readPoiOutbox(), id), id))
			resetLaneBackoff()
			void drain()
		},
		[commit, drain, resetLaneBackoff],
	)

	// The fast path's own in-flight bookkeeping, shared with
	// `usePoiCreationSubmission`'s bespoke pipeline rather than each reimplementing it.
	const { registerSending, discardSending, retrySending } = useOutboxFastPathRegistry(commit, drain)

	const submit = useCallback(
		async (entry: OutboxEntry): Promise<SubmitOutcome> => {
			const connectivity = await readConnectivity()
			// The fast path used to fire whenever the transport looked online,
			// regardless of what was already waiting: a status change sent directly while
			// an earlier "Indisponible" was still queued behind a dead zone could reach the
			// server first, so the PC would see the two applied out of the order their
			// author actually made them in. Only take the direct path when the queue is
			// genuinely empty (a `failed` entry excepted — it never sends again on its own,
			// see `hasOutstandingEntries`); otherwise this entry must wait its turn behind
			// whatever is already pending or in flight, exactly like every other write.
			if (connectivity.online && !hasOutstandingEntries(readPoiOutbox())) {
				// Without this, a second `submit()` made while this one is still
				// awaiting its response would also read the queue as empty (this fast path
				// never touched it) and also take the direct path, racing this one
				// unordered — the exact bug this ordering closes. Registering first makes
				// the second call's `hasOutstandingEntries` see this one in flight.
				const { accepted } = await registerSending(entry)
				if (!accepted) return { kind: 'queued', accepted: false }
				try {
					await sendOutboxEntry(trpcClient, entry)
					invalidateForEntry(queryClient, trpc, entry)
					await discardSending(entry.id)
					return { kind: 'sent' }
				} catch (error) {
					const verdict = classifySendFailure(error)
					if (verdict.kind === 'give-up') {
						await discardSending(entry.id)
						return { kind: 'gave-up', messageKey: verdict.messageKey }
					}
					// A flaky signal, not true airplane mode — leave it queued for the drain
					// loop rather than falling through to a second `enqueueEntry` of the same
					// entry (it is already there, as `sending`).
					await retrySending(entry.id)
					return { kind: 'queued', accepted: true }
				}
			}
			const result = enqueueEntry(readPoiOutbox(), entry)
			await commit(result.entries)
			if (result.accepted) void drain()
			return { kind: 'queued', accepted: result.accepted }
		},
		[commit, drain, trpcClient, queryClient, trpc, registerSending, discardSending, retrySending],
	)

	// Memoized: screens depending on the whole `outbox` object need a stable reference.
	return useMemo(
		() => ({
			entries,
			enqueue,
			cancel,
			dismiss,
			retry,
			drain,
			submit,
			registerSending,
			discardSending,
			retrySending,
		}),
		[
			entries,
			enqueue,
			cancel,
			dismiss,
			retry,
			drain,
			submit,
			registerSending,
			discardSending,
			retrySending,
		],
	)
}
