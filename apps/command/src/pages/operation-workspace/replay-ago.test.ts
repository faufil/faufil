import { describe, expect, it } from 'vitest'

import { formatReplayAgo } from './replay-ago'

describe('formatReplayAgo', () => {
	it('reads minutes under an hour, hours and padded minutes above', () => {
		expect(formatReplayAgo(12 * 60_000)).toBe('12 min')
		expect(formatReplayAgo((3 * 60 + 1) * 60_000)).toBe('3 h 01')
		expect(formatReplayAgo(-5_000)).toBe('0 min')
	})
})
