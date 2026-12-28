// The in-process half of the "Faufil" block of the Server tab: requests,
// 5xx and latency per minute, event-loop delay, process memory. Nothing is added to the API's
// dependencies: Hono middleware, `perf_hooks` and `process.memoryUsage()`.
import { type IntervalHistogram, monitorEventLoopDelay } from 'node:perf_hooks'
import { RequestWindow, type RequestWindowSnapshot } from '@faufil/domain'
import type { MiddlewareHandler } from 'hono'

// The window the sampler drains once a minute. One instance per process: the API is a single
// replica.
export const requestWindow = new RequestWindow()

// A tRPC call that fails reaches the client as a 200 inside a batch or a stream, so its HTTP
// status says nothing: those are counted by `countTrpcServerError` from the router's `onError`
// instead, and the middleware leaves the 5xx of `/trpc` alone to avoid counting one failure
// twice.
export function requestMetrics(): MiddlewareHandler {
	return async (c, next) => {
		const started = performance.now()
		await next()
		requestWindow.recordRequest(performance.now() - started)
		if (c.res.status >= 500 && !c.req.path.startsWith('/trpc')) requestWindow.recordServerError()
	}
}

// The tRPC codes that map to an HTTP 5xx.
const TRPC_SERVER_FAULTS = new Set([
	'INTERNAL_SERVER_ERROR',
	'NOT_IMPLEMENTED',
	'BAD_GATEWAY',
	'SERVICE_UNAVAILABLE',
	'GATEWAY_TIMEOUT',
])

export function isTrpcServerFault(code: string): boolean {
	return TRPC_SERVER_FAULTS.has(code)
}

export function countTrpcServerError(): void {
	requestWindow.recordServerError()
}

export interface InProcessReading extends RequestWindowSnapshot {
	eventLoopDelayP99Ms: number | null
	processRssBytes: number
}

export interface InProcessCollector {
	drain: () => InProcessReading
	stop: () => void
}

const NS_PER_MS = 1e6

// Starts the event-loop delay histogram. `drain()` reads and resets it together with the
// request window, so every figure covers the same minute.
export function startInProcessCollector(window: RequestWindow = requestWindow): InProcessCollector {
	const histogram: IntervalHistogram = monitorEventLoopDelay({ resolution: 20 })
	histogram.enable()
	return {
		drain: () => {
			const p99 = histogram.count > 0 ? histogram.percentile(99) / NS_PER_MS : null
			histogram.reset()
			return {
				...window.drain(),
				eventLoopDelayP99Ms: p99,
				processRssBytes: process.memoryUsage.rss(),
			}
		},
		stop: () => histogram.disable(),
	}
}
