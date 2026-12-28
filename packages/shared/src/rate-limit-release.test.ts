import { describe, expect, it } from 'vitest'

import { createRateLimiter } from './rate-limit'

// `.release()` gives back a hit whose action did not happen.
describe('createRateLimiter().release', () => {
	it('gives back one hit of the current window', () => {
		const limit = createRateLimiter({ windowMs: 1000, max: 2 })

		expect(limit('ip-a')).toBe(true)
		expect(limit('ip-a')).toBe(true)
		limit.release('ip-a')
		expect(limit('ip-a')).toBe(true)
		expect(limit('ip-a')).toBe(false)
	})

	it('does nothing for an unknown key or an expired window', () => {
		let clock = 0
		const limit = createRateLimiter({ windowMs: 1000, max: 1, now: () => clock })

		limit.release('ip-b')
		expect(limit('ip-b')).toBe(true)
		expect(limit('ip-b')).toBe(false)
		clock = 1000
		limit.release('ip-b')
		expect(limit('ip-b')).toBe(true)
		expect(limit('ip-b')).toBe(false)
	})
})
