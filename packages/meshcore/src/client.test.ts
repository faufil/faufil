import { describe, expect, it, vi } from 'vitest'

import { createCompanionClient } from './client'

describe('companion client', () => {
	it('answers a command with its own frame, past a radio-log push', async () => {
		const sent: number[][] = []
		const client = createCompanionClient({
			send: async (bytes) => {
				sent.push(Array.from(bytes))
				setTimeout(() => {
					client.receive(Uint8Array.from([0x88, 1, 2]))
					client.receive(Uint8Array.from([0]))
				}, 0)
			},
		})
		await client.setRegion(null)
		expect(sent).toEqual([[54, 0]])
	})

	it('rejects an error answer and times out on silence', async () => {
		vi.useFakeTimers()
		const client = createCompanionClient({ send: async () => undefined }, { timeoutMs: 100 })
		const silent = client.setRegion(null)
		const assertion = expect(silent).rejects.toThrow('timeout on command 54')
		await vi.advanceTimersByTimeAsync(150)
		await assertion
		vi.useRealTimers()

		const failing = createCompanionClient({
			send: async () => void setTimeout(() => failing.receive(Uint8Array.from([1, 6])), 0),
		})
		await expect(failing.setRegion(null)).rejects.toThrow('expected ok, got error 6')
	})

	it('reports a truncated notification without answering with it', () => {
		const onTruncated = vi.fn()
		const client = createCompanionClient({ send: async () => undefined }, { onTruncated })
		client.receive(Uint8Array.from([13, 9]))
		expect(onTruncated).toHaveBeenCalledWith(13)
	})
})
