import { describe, expect, it } from 'vitest'

import { createRateLimiter } from './rate-limit'
import { createExpirySweep } from './rate-limit-sweep'

// An entry whose window has ended is dropped, so a stream of distinct IPs that
// each send one request does not grow the table forever.
describe('createExpirySweep', () => {
	it('drops expired entries once a window has passed', () => {
		const hits = new Map<string, { resetAt: number }>()
		for (let i = 0; i < 100; i++) hits.set(`ip-${i}`, { resetAt: 1000 })
		const sweep = createExpirySweep(hits, 1000, 0)

		sweep(999)
		expect(hits.size).toBe(100)

		sweep(1000)
		expect(hits.size).toBe(0)
	})

	it('keeps entries whose window is still running during a sweep', () => {
		const hits = new Map([
			['ip-old', { resetAt: 1000 }],
			['ip-recent', { resetAt: 1600 }],
		])
		const sweep = createExpirySweep(hits, 1000, 0)

		sweep(1000)

		expect([...hits.keys()]).toEqual(['ip-recent'])
	})

	it('waits a full window before sweeping again', () => {
		const hits = new Map([['ip-a', { resetAt: 1200 }]])
		const sweep = createExpirySweep(hits, 1000, 0)

		sweep(1000)
		sweep(1500)
		expect(hits.size).toBe(1)

		sweep(2000)
		expect(hits.size).toBe(0)
	})

	it('still limits a key that survives a sweep', () => {
		let now = 0
		const limit = createRateLimiter({ windowMs: 1000, max: 1, now: () => now })

		limit('ip-old')
		now = 600
		limit('ip-recent')
		now = 1000
		limit('ip-new')

		expect(limit('ip-recent')).toBe(false)
		expect(limit('ip-old')).toBe(true)
	})
})
