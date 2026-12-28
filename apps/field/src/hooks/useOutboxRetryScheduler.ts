import { useCallback, useEffect, useRef } from 'react'

// The drain loop's retry cadence after a retryable failure (useFieldOutbox.ts's
// `drain`), for a server that never answers while the transport stays "online", which no
// connectivity transition fires for. Doubles on each consecutive failure, capped, and
// resets once something gets through. `urgent` (an SOS waiting) caps it at 10 s.
const OUTBOX_RETRY_BASE_MS = 5_000
const OUTBOX_RETRY_MAX_MS = 2 * 60_000
const OUTBOX_RETRY_URGENT_MAX_MS = 10_000

export interface OutboxRetryScheduler {
	scheduleRetry: (urgent?: boolean) => void
	clearRetryTimer: () => void
	resetAttempts: () => void
	// Keeps the scheduler on the latest `drain` without `scheduleRetry`'s identity depending
	// on it: `drain` depends on `scheduleRetry`, so they cannot reference each other.
	registerDrain: (drain: () => Promise<void>) => void
}

export function useOutboxRetryScheduler(): OutboxRetryScheduler {
	const drainRef = useRef<() => Promise<void>>(async () => {})
	const retryAttemptRef = useRef(0)
	const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	const clearRetryTimer = useCallback(() => {
		if (retryTimerRef.current) {
			clearTimeout(retryTimerRef.current)
			retryTimerRef.current = null
		}
	}, [])

	// Arms (or re-arms) the next automatic attempt. Idempotent while a timer is already
	// pending — a connectivity transition and a retryable failure racing to schedule at
	// the same time must not stack two timers, only replace one.
	const scheduleRetry = useCallback(
		(urgent = false) => {
			clearRetryTimer()
			const attempt = retryAttemptRef.current
			const max = urgent ? OUTBOX_RETRY_URGENT_MAX_MS : OUTBOX_RETRY_MAX_MS
			const delay = Math.min(OUTBOX_RETRY_BASE_MS * 2 ** attempt, max)
			retryAttemptRef.current = attempt + 1
			retryTimerRef.current = setTimeout(() => {
				retryTimerRef.current = null
				void drainRef.current()
			}, delay)
		},
		[clearRetryTimer],
	)

	const resetAttempts = useCallback(() => {
		retryAttemptRef.current = 0
	}, [])

	const registerDrain = useCallback((drain: () => Promise<void>) => {
		drainRef.current = drain
	}, [])

	useEffect(() => clearRetryTimer, [clearRetryTimer])

	return { scheduleRetry, clearRetryTimer, resetAttempts, registerDrain }
}
