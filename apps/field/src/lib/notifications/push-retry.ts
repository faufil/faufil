// When the push registration tries again after a failure. A plain scheduler over injected
// timers, so the delays are testable with a simulated clock. It only knows "an attempt
// failed", "it worked", "something suggests trying now": which step to retry is the
// orchestrator's business (push-session.ts).
//
// It retries only while the OS lets the app run: nothing here asks for a background wake-up.

// 30 s, 1, 2, 5, then 15 min, and every 15 min after that.
const PUSH_RETRY_DELAYS_MS = [30_000, 60_000, 120_000, 300_000, 900_000] as const
// The network coming back or the app returning to the foreground retries at once, but never
// sooner than this after the previous attempt.
const PUSH_RETRY_MIN_GAP_MS = 30_000

export interface RetryTimers {
	setTimeout(callback: () => void, ms: number): unknown
	clearTimeout(handle: unknown): void
	now(): number
}

export const systemTimers: RetryTimers = {
	setTimeout: (callback, ms) => setTimeout(callback, ms),
	clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
	now: () => Date.now(),
}

export function retryDelayMs(failures: number): number {
	const index = Math.min(Math.max(failures, 1), PUSH_RETRY_DELAYS_MS.length) - 1
	return PUSH_RETRY_DELAYS_MS[index] ?? PUSH_RETRY_DELAYS_MS[PUSH_RETRY_DELAYS_MS.length - 1]
}

export interface RetrySchedule {
	// Run an attempt now (the first one, at start).
	runNow(): void
	// The attempt failed: wait the next delay, then run again.
	failed(): void
	// Registered, or nothing left to retry: no more retries until the next failure.
	done(): void
	// The network came back or the app came to the foreground: run now if a retry is waiting
	// and the previous attempt is at least `PUSH_RETRY_MIN_GAP_MS` old.
	nudge(): void
	// Unmount or sign-out: nothing runs after this, the timer is cleared.
	stop(): void
	// Failed attempts since the last success.
	readonly failures: number
}

export function createRetrySchedule(
	run: () => void,
	timers: RetryTimers = systemTimers,
): RetrySchedule {
	let failures = 0
	let timer: unknown = null
	let waiting = false
	let stopped = false
	let lastRunAt = Number.NEGATIVE_INFINITY

	const clear = () => {
		if (timer !== null) timers.clearTimeout(timer)
		timer = null
	}
	const fire = () => {
		if (stopped) return
		clear()
		waiting = false
		lastRunAt = timers.now()
		run()
	}

	return {
		runNow: fire,
		failed() {
			if (stopped) return
			failures += 1
			waiting = true
			clear()
			timer = timers.setTimeout(fire, retryDelayMs(failures))
		},
		done() {
			failures = 0
			waiting = false
			clear()
		},
		nudge() {
			if (stopped || !waiting) return
			if (timers.now() - lastRunAt < PUSH_RETRY_MIN_GAP_MS) return
			fire()
		},
		stop() {
			stopped = true
			waiting = false
			clear()
		},
		get failures() {
			return failures
		},
	}
}
