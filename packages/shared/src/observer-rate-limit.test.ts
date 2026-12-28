import { TRPCError } from '@trpc/server'
import { describe, expect, it } from 'vitest'

import { createObserverThrottle } from './observer-rate-limit'

describe('createObserverThrottle', () => {
	it('throws TOO_MANY_REQUESTS for an OBSERVER past the cap', () => {
		const throttle = createObserverThrottle(60_000, 2)
		throttle('OBSERVER', 'user-1')
		throttle('OBSERVER', 'user-1')
		expect(() => throttle('OBSERVER', 'user-1')).toThrow(TRPCError)
		try {
			throttle('OBSERVER', 'user-1')
		} catch (error) {
			expect(error).toBeInstanceOf(TRPCError)
			expect((error as TRPCError).code).toBe('TOO_MANY_REQUESTS')
		}
	})

	it('never throttles a non-OBSERVER role, however many calls', () => {
		const throttle = createObserverThrottle(60_000, 2)
		for (let i = 0; i < 10; i++) {
			expect(() => throttle('ADMIN', 'user-1')).not.toThrow()
		}
	})

	it('keys the limit per caller, not globally', () => {
		const throttle = createObserverThrottle(60_000, 1)
		throttle('OBSERVER', 'user-1')
		expect(() => throttle('OBSERVER', 'user-1')).toThrow(TRPCError)
		// A different key (a different OBSERVER's user id) is unaffected.
		expect(() => throttle('OBSERVER', 'user-2')).not.toThrow()
	})
})
