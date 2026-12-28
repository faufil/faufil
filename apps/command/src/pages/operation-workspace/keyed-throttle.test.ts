import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createKeyedThrottle } from './keyed-throttle'

describe('createKeyedThrottle', () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it('runs the first call at once and folds a burst into one more run at the end of the second', () => {
		const throttle = createKeyedThrottle(1000)
		const run = vi.fn()

		for (let i = 0; i < 30; i++) throttle.run('fil-a', run)
		expect(run).toHaveBeenCalledTimes(1)

		vi.advanceTimersByTime(999)
		expect(run).toHaveBeenCalledTimes(1)
		vi.advanceTimersByTime(1)
		expect(run).toHaveBeenCalledTimes(2)

		vi.advanceTimersByTime(5000)
		expect(run).toHaveBeenCalledTimes(2)
	})

	it('runs at once again once the second has passed without a call', () => {
		const throttle = createKeyedThrottle(1000)
		const run = vi.fn()

		throttle.run('fil-a', run)
		vi.advanceTimersByTime(1000)
		throttle.run('fil-a', run)
		expect(run).toHaveBeenCalledTimes(2)
	})

	it('keeps one window per key', () => {
		const throttle = createKeyedThrottle(1000)
		const runA = vi.fn()
		const runB = vi.fn()

		throttle.run('fil-a', runA)
		throttle.run('fil-b', runB)
		expect(runA).toHaveBeenCalledTimes(1)
		expect(runB).toHaveBeenCalledTimes(1)
	})

	it('drops the pending run on cancel', () => {
		const throttle = createKeyedThrottle(1000)
		const run = vi.fn()

		throttle.run('fil-a', run)
		throttle.run('fil-a', run)
		throttle.cancel()
		vi.advanceTimersByTime(2000)
		expect(run).toHaveBeenCalledTimes(1)
	})
})
