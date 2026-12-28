import { describe, expect, it } from 'vitest'

import {
	ageDuration,
	ageSince,
	durationCount,
	durationMessageKey,
	estimatedDuration,
	formatDistanceMeters,
	formatElapsedSince,
} from './duration'

// A 10-hour route read « ~622 min » and a day-old position « il y a 1447 min ».
// Every boundary below is one the ticket names explicitly, because an off-by-one at 60 or
// 24 is exactly how a rewrite like this goes wrong quietly.
describe('estimatedDuration — a route ETA', () => {
	it('keeps the short cases rendering exactly as before', () => {
		expect(estimatedDuration(0)).toEqual({ unit: 'lessThanMinute' })
		expect(estimatedDuration(20)).toEqual({ unit: 'lessThanMinute' })
		expect(estimatedDuration(12 * 60)).toEqual({ unit: 'minutes', minutes: 12 })
	})

	// The headline case from the ticket.
	it('escalates a 622-minute route to hours', () => {
		expect(estimatedDuration(622 * 60)).toEqual({ unit: 'hours', hours: 10 })
	})

	it('escalates past a day to days', () => {
		expect(estimatedDuration(25 * 3600)).toEqual({ unit: 'days', days: 1 })
		expect(estimatedDuration(50 * 3600)).toEqual({ unit: 'days', days: 2 })
	})

	describe('boundaries', () => {
		// 30 s rounds to 1 min, so the « < 1 min » cutoff sits below it — the pre-existing
		// behaviour (`Math.round(seconds / 60) < 1`), preserved deliberately.
		it('crosses out of « < 1 min » where rounding says a minute', () => {
			expect(estimatedDuration(29)).toEqual({ unit: 'lessThanMinute' })
			expect(estimatedDuration(30)).toEqual({ unit: 'minutes', minutes: 1 })
		})

		it('crosses from minutes to hours at 60 minutes', () => {
			expect(estimatedDuration(59 * 60)).toEqual({ unit: 'minutes', minutes: 59 })
			expect(estimatedDuration(60 * 60)).toEqual({ unit: 'hours', hours: 1 })
		})

		it('crosses from hours to days at 24 hours', () => {
			expect(estimatedDuration(23 * 3600)).toEqual({ unit: 'hours', hours: 23 })
			expect(estimatedDuration(24 * 3600)).toEqual({ unit: 'days', days: 1 })
		})

		// An estimate rounds up to the next unit rather than reporting « ~59 min » for
		// something that is, to the caller, an hour.
		it('rounds to the nearest minute before escalating', () => {
			expect(estimatedDuration(59.6 * 60)).toEqual({ unit: 'hours', hours: 1 })
		})
	})
})

describe('ageDuration — « il y a … »', () => {
	it('shows seconds below a minute, unlike an ETA', () => {
		expect(ageDuration(13)).toEqual({ unit: 'seconds', seconds: 13 })
		expect(ageDuration(0)).toEqual({ unit: 'seconds', seconds: 0 })
	})

	it('escalates a day-old position to days rather than 1447 minutes', () => {
		expect(ageDuration(1447 * 60)).toEqual({ unit: 'days', days: 1 })
	})

	describe('boundaries', () => {
		it('crosses from seconds to minutes at 60 s', () => {
			expect(ageDuration(59)).toEqual({ unit: 'seconds', seconds: 59 })
			expect(ageDuration(60)).toEqual({ unit: 'minutes', minutes: 1 })
		})

		it('crosses from minutes to hours at 60 min', () => {
			expect(ageDuration(59 * 60)).toEqual({ unit: 'minutes', minutes: 59 })
			expect(ageDuration(60 * 60)).toEqual({ unit: 'hours', hours: 1 })
		})

		it('crosses from hours to days at 24 h', () => {
			expect(ageDuration(23 * 3600)).toEqual({ unit: 'hours', hours: 23 })
			expect(ageDuration(24 * 3600)).toEqual({ unit: 'days', days: 1 })
		})
	})

	// Claiming a reading is older than it is would be a lie in the one direction that
	// matters: this number is what tells someone whether to trust a position.
	it('floors rather than rounds, so an age is never overstated', () => {
		expect(ageDuration(119)).toEqual({ unit: 'minutes', minutes: 1 })
		expect(ageDuration(59.9 * 60)).toEqual({ unit: 'minutes', minutes: 59 })
	})

	// Clock skew between a server stamp and a device must read as "just now".
	it('clamps a future timestamp at zero instead of going negative', () => {
		expect(ageDuration(-30)).toEqual({ unit: 'seconds', seconds: 0 })
		const now = new Date('2026-01-01T12:00:00Z')
		expect(ageSince(new Date('2026-01-01T12:00:05Z'), now)).toEqual({
			unit: 'seconds',
			seconds: 0,
		})
	})

	it('measures from a Date', () => {
		const now = new Date('2026-01-01T12:00:00Z')
		expect(ageSince(new Date('2026-01-01T09:00:00Z'), now)).toEqual({ unit: 'hours', hours: 3 })
	})
})

// The original shape, moved but deliberately not folded into the escalation above: an
// Operation's running time is where the second unit earns its place.
describe('formatElapsedSince — unchanged two-unit form', () => {
	const now = new Date('2026-01-01T12:00:00Z')

	it('still renders 1 h 30 min as two units', () => {
		expect(formatElapsedSince(new Date('2026-01-01T10:30:00Z'), now)).toEqual({
			unit: 'hoursMinutes',
			hours: 1,
			minutes: 30,
		})
	})

	it('keeps its own boundaries', () => {
		expect(formatElapsedSince(new Date('2026-01-01T11:01:00Z'), now)).toEqual({
			unit: 'minutes',
			minutes: 59,
		})
		expect(formatElapsedSince(new Date('2025-12-31T11:00:00Z'), now)).toEqual({
			unit: 'days',
			days: 1,
		})
	})
})

describe('formatDistanceMeters — in the reader’s language', () => {
	it('keeps metres whole, then one decimal with the language’s separator', () => {
		expect(formatDistanceMeters(999, 'en')).toBe('999 m')
		expect(formatDistanceMeters(1200, 'fr')).toBe('1,2 km')
		expect(formatDistanceMeters(1200, 'en')).toBe('1.2 km')
	})
})

describe('the i18n seam', () => {
	// Wording stays in packages/i18n; this package must not hold French.
	it('gives every unit its own key', () => {
		const keys = [
			durationMessageKey({ unit: 'lessThanMinute' }),
			durationMessageKey({ unit: 'seconds', seconds: 1 }),
			durationMessageKey({ unit: 'minutes', minutes: 1 }),
			durationMessageKey({ unit: 'hours', hours: 1 }),
			durationMessageKey({ unit: 'days', days: 1 }),
		]

		expect(new Set(keys).size).toBe(keys.length)
		expect(keys.every((key) => key.startsWith('common.duration.'))).toBe(true)
	})

	// i18next selects the plural form from this count.
	it('carries the count for interpolation and pluralisation', () => {
		expect(durationCount({ unit: 'hours', hours: 10 })).toBe(10)
		expect(durationCount({ unit: 'seconds', seconds: 13 })).toBe(13)
		expect(durationCount({ unit: 'lessThanMinute' })).toBe(0)
	})
})
