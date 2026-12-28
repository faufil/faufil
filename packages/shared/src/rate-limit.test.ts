import { describe, expect, it } from 'vitest'

import { createRateLimiter } from './rate-limit'

describe('createRateLimiter', () => {
	it('allows up to `max` requests within the window', () => {
		const limit = createRateLimiter({ windowMs: 1000, max: 3 })

		expect(limit('ip-a')).toBe(true)
		expect(limit('ip-a')).toBe(true)
		expect(limit('ip-a')).toBe(true)
	})

	it('rejects requests past `max` within the same window', () => {
		const limit = createRateLimiter({ windowMs: 1000, max: 2 })

		expect(limit('ip-a')).toBe(true)
		expect(limit('ip-a')).toBe(true)
		expect(limit('ip-a')).toBe(false)
		expect(limit('ip-a')).toBe(false)
	})

	it('tracks each key independently', () => {
		const limit = createRateLimiter({ windowMs: 1000, max: 1 })

		expect(limit('ip-a')).toBe(true)
		expect(limit('ip-b')).toBe(true)
		expect(limit('ip-a')).toBe(false)
		expect(limit('ip-b')).toBe(false)
	})

	it('resets the count once the window elapses', () => {
		let now = 0
		const limit = createRateLimiter({ windowMs: 1000, max: 1, now: () => now })

		expect(limit('ip-a')).toBe(true)
		expect(limit('ip-a')).toBe(false)

		now = 1000
		expect(limit('ip-a')).toBe(true)
	})

	it('does not reset mid-window (boundary just before reset stays limited)', () => {
		let now = 0
		const limit = createRateLimiter({ windowMs: 1000, max: 1, now: () => now })

		expect(limit('ip-a')).toBe(true)

		now = 999
		expect(limit('ip-a')).toBe(false)
	})

	it('.reset() clears all tracked keys', () => {
		const limit = createRateLimiter({ windowMs: 1000, max: 1 })

		expect(limit('ip-a')).toBe(true)
		expect(limit('ip-a')).toBe(false)

		limit.reset()

		expect(limit('ip-a')).toBe(true)
	})
})
