import { describe, expect, it } from 'vitest'

import { formatRemaining } from './operation-planned-end'

describe('formatRemaining', () => {
	it('splits the time left into hours and minutes, rounding up', () => {
		expect(formatRemaining(23 * 3_600_000 + 59 * 60_000 + 1)).toEqual({ hours: 24, minutes: 0 })
		expect(formatRemaining(90 * 60_000)).toEqual({ hours: 1, minutes: 30 })
	})
	it('never goes negative', () => {
		expect(formatRemaining(-5000)).toEqual({ hours: 0, minutes: 0 })
	})
})
