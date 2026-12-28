import { describe, expect, it, vi } from 'vitest'

import { createWatchTick } from './server-watch-loop'

describe('createWatchTick', () => {
	it('runs every task with the tick time, and keeps going when one throws', async () => {
		const now = new Date('2026-12-19T12:00:00Z')
		const ran: Date[] = []
		const log = vi.fn()
		const tick = createWatchTick(
			[
				{
					name: 'broken',
					run: async () => {
						throw new Error('boom')
					},
				},
				{
					name: 'ok',
					run: async (at) => {
						ran.push(at)
					},
				},
			],
			{ now: () => now, log },
		)
		await tick()
		expect(ran).toEqual([now])
		expect(log).toHaveBeenCalledWith('[server-watch] broken failed', expect.any(Error))
	})

	it('skips a tick while the previous pass is still running', async () => {
		let release: () => void = () => {}
		const run = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					release = resolve
				}),
		)
		const tick = createWatchTick([{ name: 'slow', run }], { now: () => new Date(), log: vi.fn() })
		const first = tick()
		await tick()
		expect(run).toHaveBeenCalledTimes(1)
		release()
		await first
	})
})
