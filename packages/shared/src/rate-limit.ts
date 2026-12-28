// In-memory fixed-window rate limiter, no Redis (self-hosted, cahier des
// charges §1/§6), keyed by client IP on apps/api's Hono routes, by caller with `rateLimitByUser`
// (debug-log upload). Per process: one apps/api instance. `now` is
// injectable for tests, `.reset()` clears state, `.retryAfterMs(key)` feeds `Retry-After`,
// `.release(key)` gives back a hit whose action did not happen.

import { TRPCError } from '@trpc/server'
import { createExpirySweep } from './rate-limit-sweep'
import { middleware } from './trpc'

interface RateLimiterOptions {
	windowMs: number
	max: number
	now?: () => number
}

export interface RateLimiter {
	(key: string): boolean
	reset: () => void
	retryAfterMs: (key: string) => number
	release: (key: string) => void
}

export function createRateLimiter({
	windowMs,
	max,
	now = Date.now,
}: RateLimiterOptions): RateLimiter {
	const hits = new Map<string, { count: number; resetAt: number }>()
	const sweep = createExpirySweep(hits, windowMs, now())

	const check = ((key: string): boolean => {
		const current = now()
		sweep(current)
		const entry = hits.get(key)

		if (!entry || current >= entry.resetAt) {
			hits.set(key, { count: 1, resetAt: current + windowMs })
			return true
		}

		if (entry.count >= max) return false

		entry.count += 1
		return true
	}) as RateLimiter

	check.reset = () => hits.clear()
	check.release = (key) => {
		const entry = hits.get(key)
		if (entry && entry.count > 0) entry.count -= 1 // an expired window is reset on the next hit
	}
	check.retryAfterMs = (key) => Math.max(0, (hits.get(key)?.resetAt ?? now()) - now())

	return check
}

// Wraps a `RateLimiter` as a tRPC middleware keyed by the caller's user id, composed AFTER
// `protectedProcedure` (it also refuses an unauthenticated caller, so it is safe standalone). Over
// the limit it throws `TOO_MANY_REQUESTS`, a retryable signal the client acts on (back off, retry
// later, keeping its high-water so no entry is lost), never a silent drop.
export function rateLimitByUser(limiter: RateLimiter) {
	return middleware(({ ctx, next }) => {
		if (!ctx.session) throw new TRPCError({ code: 'UNAUTHORIZED' })
		if (!limiter(ctx.session.user.id)) {
			throw new TRPCError({
				code: 'TOO_MANY_REQUESTS',
				message: 'Rate limit exceeded — retry later.',
			})
		}
		return next()
	})
}
