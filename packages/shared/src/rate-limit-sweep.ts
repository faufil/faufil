// Drops the rate limiter's expired entries: without it, every distinct key ever seen
// stayed in memory. Runs at most once per window, on the next call, and uses no timer, so
// nothing keeps the process alive.
export function createExpirySweep(
	hits: Map<string, { resetAt: number }>,
	windowMs: number,
	start: number,
): (current: number) => void {
	let nextSweepAt = start + windowMs

	return (current) => {
		if (current < nextSweepAt) return
		for (const [key, entry] of hits) {
			if (current >= entry.resetAt) hits.delete(key)
		}
		nextSweepAt = current + windowMs
	}
}
