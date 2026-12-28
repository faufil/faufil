import { describe, expect, it } from 'vitest'

import { createEventBus } from './event-bus'

describe('createEventBus', () => {
	it('has no listener cap — safe past the default MaxListenersExceededWarning threshold of 10', () => {
		const bus = createEventBus<{ event: { value: number } }>()
		expect(bus.emitter.getMaxListeners()).toBe(0)
	})

	it('removes its internal listener once every subscriber disconnects, even with many concurrent ones', async () => {
		const bus = createEventBus<{ event: { value: number } }>()

		const iterators = Array.from({ length: 15 }, () => bus.iterate('event'))
		// Drives every generator up to its first `yield` — a real suspension
		// point `.return()` can interrupt cleanly, unlike mid-`await` — by
		// having each one actually receive one event first.
		const firstResults = Promise.all(iterators.map((iterator) => iterator.next()))
		bus.emit('event', { value: 1 })
		await firstResults

		expect(bus.emitter.listenerCount('event')).toBe(15)

		await Promise.all(iterators.map((iterator) => iterator.return?.()))

		expect(bus.emitter.listenerCount('event')).toBe(0)
		expect(bus.emitter.listenerCount('error')).toBe(0)
	})
})
