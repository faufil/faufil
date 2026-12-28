import { afterEach, describe, expect, it, vi } from 'vitest'

import { STALE_AFTER_MS, getPresenceTier } from './presence'

afterEach(() => {
	vi.useRealTimers()
})

describe('getPresenceTier (one threshold for both apps)', () => {
	it('keeps the two-minute cutoff', () => {
		expect(STALE_AFTER_MS).toBe(2 * 60 * 1000)
	})

	it('reads a just-captured position as fresh', () => {
		expect(getPresenceTier(new Date())).toBe('fresh')
	})

	it('reads a position older than the threshold as stale', () => {
		expect(getPresenceTier(new Date(Date.now() - 3 * 60_000))).toBe('stale')
	})

	// The boundary is inclusive on the fresh side, and asserted here because both apps
	// now depend on this exact answer — a silent drift would show a PC operator and the
	// crew member they are talking to two different verdicts on the same position.
	it('treats exactly the threshold as fresh, and one millisecond past it as stale', () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date('2026-08-11T12:00:00Z'))
		const atThreshold = new Date(Date.now() - STALE_AFTER_MS)
		const justPast = new Date(Date.now() - STALE_AFTER_MS - 1)

		expect(getPresenceTier(atThreshold)).toBe('fresh')
		expect(getPresenceTier(justPast)).toBe('stale')
	})

	// `unknown` is a display tier, not a second threshold — nothing was ever captured.
	it('reads a missing capture as unknown, never as stale', () => {
		expect(getPresenceTier(null)).toBe('unknown')
		expect(getPresenceTier(undefined)).toBe('unknown')
	})

	// Positions cross the wire as ISO strings (no superjson transformer), so both apps
	// hand this a string as often as a Date.
	it('accepts an ISO string as readily as a Date', () => {
		expect(getPresenceTier(new Date().toISOString())).toBe('fresh')
		expect(getPresenceTier(new Date(Date.now() - 10 * 60_000).toISOString())).toBe('stale')
	})
})
