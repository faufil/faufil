// One request at a time, and a new one at most once per interval, counted from the start of
// the previous attempt, failed or not. Shared by the headless task's mission context
// and the background destination refresh: both are driven by GPS fixes, which can
// arrive once a second, and a phone with no answer from the server must not pile them up.
export interface RequestPacer {
	// Runs `request` when one is due and resolves to its answer, otherwise resolves to `null`
	// without running it. A failed request rejects, and still counts as an attempt.
	run<T>(request: () => Promise<T>): Promise<{ value: T } | null>
	reset(): void
}

export function createRequestPacer(
	intervalMs: number,
	now: () => number = () => Date.now(),
): RequestPacer {
	let inFlight = false
	let lastStartedAt: number | null = null

	function due(at: number): boolean {
		if (inFlight) return false
		if (lastStartedAt === null) return true
		// A clock set backwards must not hold the refresh off until it catches up again.
		if (at < lastStartedAt) return true
		return at - lastStartedAt >= intervalMs
	}

	return {
		async run(request) {
			const at = now()
			if (!due(at)) return null
			inFlight = true
			lastStartedAt = at
			try {
				return { value: await request() }
			} finally {
				inFlight = false
			}
		},
		reset() {
			inFlight = false
			lastStartedAt = null
		},
	}
}
