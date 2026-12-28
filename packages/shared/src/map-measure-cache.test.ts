import { describe, expect, it } from 'vitest'

import { SUPERSEDED, createLatestQueue, createProximityCache } from './map-measure-cache'

const keepAll = () => true
// About 11 m and 33 m north of `here`.
const here = { lat: 45, lon: 5 }
const near = { lat: 45.0001, lon: 5 }
const far = { lat: 45.0003, lon: 5 }

describe('createProximityCache', () => {
	it('reuses an answer while every point stays within 25 m, for the time asked', async () => {
		let clock = 0
		const cache = createProximityCache<number>(() => clock)
		let calls = 0
		const compute = async () => ++calls
		expect(await cache.get('k', [here], 30_000, compute, keepAll)).toBe(1)
		expect(await cache.get('k', [near], 30_000, compute, keepAll)).toBe(1)
		expect(await cache.get('k', [far], 30_000, compute, keepAll)).toBe(2)
		clock = 30_000
		expect(await cache.get('k', [far], 30_000, compute, keepAll)).toBe(3)
	})

	it('makes one call for two identical requests at the same time', async () => {
		const cache = createProximityCache<number>()
		let calls = 0
		const compute = async () => {
			calls++
			await new Promise((resolve) => setTimeout(resolve, 5))
			return calls
		}
		const [a, b] = await Promise.all([
			cache.get('k', [here], 30_000, compute, keepAll),
			cache.get('k', [here], 30_000, compute, keepAll),
		])
		expect([a, b, calls]).toEqual([1, 1, 1])
	})

	it('forgets a failure once it settles', async () => {
		const cache = createProximityCache<string>()
		let calls = 0
		const compute = async () => (++calls === 1 ? 'unavailable' : 'ok')
		const keep = (value: string) => value === 'ok'
		expect(await cache.get('k', [here], 30_000, compute, keep)).toBe('unavailable')
		await Promise.resolve()
		expect(await cache.get('k', [here], 30_000, compute, keep)).toBe('ok')
		expect(await cache.get('k', [here], 30_000, compute, keep)).toBe('ok')
		expect(calls).toBe(2)
	})
})

describe('createLatestQueue', () => {
	function deferred() {
		let resolve: () => void = () => {}
		const promise = new Promise<void>((done) => {
			resolve = done
		})
		return { promise, resolve }
	}

	it('runs one computation at a time per Operation', async () => {
		const run = createLatestQueue()
		const gate = deferred()
		const order: string[] = []
		const first = run('op', 'alice', async () => {
			order.push('alice starts')
			await gate.promise
			order.push('alice ends')
		})
		const second = run('op', 'bob', async () => {
			order.push('bob starts')
		})
		const other = run('other-op', 'bob', async () => {
			order.push('other op')
		})
		await other
		expect(order).toEqual(['alice starts', 'other op'])
		gate.resolve()
		await Promise.all([first, second])
		expect(order).toEqual(['alice starts', 'other op', 'alice ends', 'bob starts'])
	})

	it("replaces a person's waiting request by their newer one", async () => {
		const run = createLatestQueue()
		const gate = deferred()
		const running = run('op', 'alice', () => gate.promise.then(() => 'first'))
		const waiting = run('op', 'alice', async () => 'second')
		const newest = run('op', 'alice', async () => 'third')
		gate.resolve()
		expect(await Promise.all([running, waiting, newest])).toEqual(['first', SUPERSEDED, 'third'])
	})

	it('goes on after a computation that failed', async () => {
		const run = createLatestQueue()
		const failed = run('op', 'alice', async () => {
			throw new Error('boom')
		})
		await expect(failed).rejects.toThrow('boom')
		expect(await run('op', 'alice', async () => 'next')).toBe('next')
	})
})
