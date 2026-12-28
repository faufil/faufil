// A request that never fails is worse than one that fails fast.
//
// React Native's `fetch` is built on `XMLHttpRequest`, whose `timeout` defaults to `0`
// — infinite — and which `fetch` gives no way to set. A blocked request therefore never
// rejects, it waits. A real field trace showed dozens of `position report sent` entries
// stamped at the same millisecond with durations counting *down* in ~2s steps: one
// request had left every GPS cadence for two minutes, none had completed, then they all
// unblocked at once. Worst observed: 6 minutes (`position report sent (361968 ms)`).
//
// The knock-on effect is what makes this the root cause rather than a symptom. Across
// ~950 log entries covering a whole outing there was **not one** `position report
// failed` line: the position retry queue, built precisely for a network
// outage, was dead code in practice. Nothing ever failed — everything hung. A timeout is
// what turns a hang into a failure the existing machinery can act on.
//
// Applied to the whole `httpBatchLink`, `position.*` included: the same trace shows a
// `poi.list,poiType.list,…` batch failing the same way. Every non-subscription request
// in this app is short and idempotent enough to want a ceiling.

// ~50× the measured nominal round-trip (178–306 ms in the foreground), so a slow-but-
// working cellular link never produces a false failure; and comfortably under the SDK's
// 60s `heartbeatInterval` (transistorsoft-provider.ts), so a timed-out cycle always
// resolves before the next natural trigger fires rather than overlapping it.
export const REQUEST_TIMEOUT_MS = 15_000

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

// Wraps a fetch so every request settles within `timeoutMs` instead of hanging forever.
//
// Deliberately NOT `AbortSignal.timeout(...)`, which the ticket suggested: React Native
// 0.86 polyfills `AbortController`/`AbortSignal` from the `abort-controller` npm package
// (Libraries/Core/setUpXHR.js), and that package implements only the constructor — the
// static `AbortSignal.timeout` does not exist there, so calling it throws on device.
//
// And deliberately a **race** on top of the abort. Aborting asks the transport to fail
// the request; it does not guarantee the returned promise ever settles, which is the one
// thing this whole module exists to guarantee. The abort still fires (so the socket is
// released and the native request really is cancelled), but the rejection the caller
// sees comes from the timer, independently of how the transport behaves. Anything less
// would leave the exact "it just waits" failure mode reachable through a different door.
//
// A caller-supplied `init.signal` (tRPC aborts on query cancellation) is chained rather
// than dropped: whichever fires first wins, and a caller abort surfaces the transport's
// own error rather than a misleading "timed out". The timeout rejection is a plain
// `Error` with an explicit message, not a bare `AbortError` — the diagnostic log has to
// say *why* a send failed, and "aborted" alone reads identically to a cancellation.
export function createTimeoutFetch(
	baseFetch: FetchLike,
	timeoutMs = REQUEST_TIMEOUT_MS,
): FetchLike {
	return async (input, init) => {
		const controller = new AbortController()
		const callerSignal = init?.signal
		const abortFromCaller = () => controller.abort()
		if (callerSignal?.aborted) abortFromCaller()
		else callerSignal?.addEventListener('abort', abortFromCaller)

		let timer: ReturnType<typeof setTimeout> | undefined
		const expiry = new Promise<never>((_resolve, reject) => {
			timer = setTimeout(() => {
				// Reject BEFORE aborting, not after. `abort()` runs its listeners
				// synchronously, and a transport that rejects from one of them would
				// otherwise win the race — handing the caller a bare `AbortError` instead
				// of the reason. The order here is what makes "timed out" the error the
				// diagnostic log actually records.
				reject(new Error(`Request timed out after ${timeoutMs} ms`))
				controller.abort()
			}, timeoutMs)
		})

		const request = baseFetch(input, { ...init, signal: controller.signal })
		// The loser of the race must not surface as an unhandled rejection: once the
		// timer has won, the aborted request rejects a moment later with nobody watching.
		request.catch(() => {})

		try {
			return await Promise.race([request, expiry])
		} finally {
			clearTimeout(timer)
			callerSignal?.removeEventListener('abort', abortFromCaller)
		}
	}
}
