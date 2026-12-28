import { describe, expect, it } from 'vitest'

import { isAtLiveEdge } from './replay-live-edge'

describe('isAtLiveEdge', () => {
	const now = Date.UTC(2026, 11, 26, 11, 0, 0)

	it('counts an instant within 1.5 s of now as live', () => {
		expect(isAtLiveEdge(now, now)).toBe(true)
		expect(isAtLiveEdge(now - 1500, now)).toBe(true)
	})

	it('counts an earlier instant as replay', () => {
		expect(isAtLiveEdge(now - 1501, now)).toBe(false)
		expect(isAtLiveEdge(now - 30 * 60_000, now)).toBe(false)
	})
})
