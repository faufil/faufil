import { TRPCError } from '@trpc/server'

import { createRateLimiter } from './rate-limit'

// OBSERVER is the role a public-link visitor carries, and
// exactly two doors (geocode.search, routing.coverage) allowlist it despite each
// hitting a paid external API per call. A visitor looping either is a
// billing/DoS concern, not a data leak, so only OBSERVER callers are throttled
// here — ADMIN/EDITOR/MEMBER/ACTEUR doing legitimate operational work are never
// rate-limited. Extracted out of geocode.ts/routing.ts, which both wired this
// identically; see observer-rate-limit.test.ts for the throttle behavior itself,
// which each router's own integration test no longer has to re-derive.
export function createObserverThrottle(windowMs: number, max: number) {
	const limiter = createRateLimiter({ windowMs, max })
	return function throttleObserver(role: string, key: string): void {
		if (role === 'OBSERVER' && !limiter(key)) {
			throw new TRPCError({
				code: 'TOO_MANY_REQUESTS',
				message: 'Rate limit exceeded — retry later.',
			})
		}
	}
}
