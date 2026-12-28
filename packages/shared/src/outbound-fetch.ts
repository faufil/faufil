// Every call to ORS and Photon goes through here, with a deadline. Without one,
// a routing engine that stops answering held each request for Node's default 5 minutes,
// and with it every Coordination request waiting on it.
//
// The signal also covers reading the body: `response.json()` rejects once it fires, which
// the providers already map to `unavailable`, the same as a failed call.

// The HTTP door, injectable so tests never stub the global `fetch` (see `routing.ts`).
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

// A route, a reachable area (isochrone), an address search or a reverse lookup.
export const REQUEST_TIMEOUT_MS = 10_000
// A distance matrix computes many routes at once (up to ORS's own cap per request).
export const MATRIX_TIMEOUT_MS = 30_000

// Resolved at call time, not captured, so a later replacement of the global `fetch` (a
// test harness, a polyfill) is still followed; the arrow keeps `fetch` bound.
export const defaultFetch: FetchLike = (input, init) => globalThis.fetch(input, init)

// Rejects like `fetch` itself once `timeoutMs` has passed (a `TimeoutError`), so callers
// keep a single `catch` for "unreachable" and "too slow".
export function timedFetch(
	fetchImpl: FetchLike,
	url: string,
	timeoutMs: number,
	init: RequestInit = {},
): Promise<Response> {
	return fetchImpl(url, { ...init, signal: timeoutSignal(timeoutMs) })
}

// Server code, but App Terrain typechecks it through the router types, and React Native's
// `AbortSignal` declares no static `timeout`. Node has it.
const timeoutSignal = (ms: number) =>
	(AbortSignal as typeof AbortSignal & { timeout(ms: number): AbortSignal }).timeout(ms)
