import { describe, expect, it, vi } from 'vitest'

import { createCompanionClient } from './client'

describe('companion client, default scope', () => {
	it('reads a beacon whose firmware stays silent on the default scope without the full wait', async () => {
		vi.useFakeTimers()
		const u32 = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff]
		const pad = (s: string, size: number) => [
			...Array.from(s, (c) => c.charCodeAt(0)),
			...new Array(size - s.length).fill(0),
		]
		const answers: Record<number, number[]> = {
			1: [5, 1, 22, 22, ...new Array(44).fill(0), ...u32(869525), ...u32(250000), 11, 5, 65],
			22: [13, 9, 1, 2, ...u32(0), ...pad('', 12), ...pad('Heltec', 40), ...pad('v1.12', 20), 1],
			20: [12, 0x10, 0x0f],
			31: [18, 0, ...pad('faufil-essai', 32), ...new Array(16).fill(1)],
		}
		const client = createCompanionClient({
			send: async (bytes) => {
				const answer = answers[bytes[0]]
				if (answer) setTimeout(() => client.receive(Uint8Array.from(answer)), 0)
			},
		})
		const info = client.readInfo('faufil')
		await vi.advanceTimersByTimeAsync(1500)
		await expect(info).resolves.toMatchObject({ defaultScope: 'unsupported' })
		vi.useRealTimers()
	})
})
