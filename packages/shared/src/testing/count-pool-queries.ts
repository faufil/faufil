import { AsyncLocalStorage } from 'node:async_hooks'

import { pool } from '@faufil/db'
import { vi } from 'vitest'

// Counts the `pool.query` calls made from inside `run`'s async context only. Work
// started before (a fixture's Journal write, not awaited) shares the pool and may finish during
// the measure: counting every call let it land in the count.
export async function countPoolQueries(run: () => Promise<unknown>): Promise<number> {
	const measuring = new AsyncLocalStorage<true>()
	const query = pool.query.bind(pool)
	let count = 0
	const spy = vi.spyOn(pool, 'query').mockImplementation(((...args: Parameters<typeof query>) => {
		if (measuring.getStore()) count++
		return query(...args)
	}) as typeof pool.query)
	try {
		await measuring.run(true, run)
	} finally {
		spy.mockRestore()
	}
	return count
}
