import { dayKey, resolveDaySeparatorLabel } from './day-separator'

// Built with the local-time constructor throughout (not an ISO `Z` string): both this
// module and the tests reason in calendar days on the device's own clock, so the
// fixtures must not depend on which timezone the test runner happens to be in.
describe('resolveDaySeparatorLabel', () => {
	const now = new Date(2026, 7, 31, 9, 0)

	it('labels a timestamp from today as "today"', () => {
		expect(resolveDaySeparatorLabel(new Date(2026, 7, 31, 23, 59), now)).toEqual({
			kind: 'today',
		})
	})

	it('labels a timestamp from yesterday as "yesterday", even close to midnight', () => {
		expect(resolveDaySeparatorLabel(new Date(2026, 7, 30, 0, 1), now)).toEqual({
			kind: 'yesterday',
		})
	})

	it('labels a timestamp from two days ago as a plain date, not "yesterday"', () => {
		const date = new Date(2026, 7, 29, 12, 0)
		expect(resolveDaySeparatorLabel(date, now)).toEqual({ kind: 'date', date })
	})

	it('does not conflate a 24h difference with a calendar-day difference', () => {
		// 2026-08-31 23:59 and 2026-09-01 00:01 are less than 24h apart but different days.
		const today2359 = new Date(2026, 7, 31, 23, 59)
		const tomorrow0001 = new Date(2026, 8, 1, 0, 1)
		expect(resolveDaySeparatorLabel(today2359, tomorrow0001)).toEqual({ kind: 'yesterday' })
	})
})

describe('dayKey', () => {
	it('gives the same key to two timestamps on the same calendar day', () => {
		expect(dayKey(new Date(2026, 7, 31, 0, 1))).toBe(dayKey(new Date(2026, 7, 31, 23, 59)))
	})

	it('gives a different key across a calendar-day boundary', () => {
		expect(dayKey(new Date(2026, 7, 31, 23, 59))).not.toBe(dayKey(new Date(2026, 8, 1, 0, 1)))
	})
})
