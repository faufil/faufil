import { describe, expect, it } from 'vitest'

import { fromDateTimeLocalValue, isValidInterval, toDateTimeLocalValue } from './datetime-local'

// The conversion is exactly where this kind of feature goes wrong: the control
// speaks the browser's local wall-clock with no timezone attached, the server is given
// absolute instants.
describe('datetime-local conversion', () => {
	it('round-trips an instant through the control', () => {
		const instant = new Date(2026, 7, 10, 14, 30)

		expect(fromDateTimeLocalValue(toDateTimeLocalValue(instant))?.getTime()).toBe(instant.getTime())
	})

	it('renders the local wall-clock, not UTC', () => {
		const instant = new Date(2026, 7, 10, 14, 30)

		// `toISOString().slice(0, 16)` would show a shifted hour for anyone off UTC — the
		// obvious implementation, and wrong for most of the world.
		expect(toDateTimeLocalValue(instant)).toBe('2026-08-10T14:30')
	})

	it('pads every component so the control accepts the value', () => {
		expect(toDateTimeLocalValue(new Date(2026, 0, 2, 3, 4))).toBe('2026-01-02T03:04')
	})

	// A bare `2026-08-10T14:00` is parsed as local by some engines and as UTC by others,
	// so `new Date(value)` would query a different hour depending on the browser.
	it('reads the control value as local time, explicitly', () => {
		const parsed = fromDateTimeLocalValue('2026-08-10T14:00')

		expect(parsed?.getFullYear()).toBe(2026)
		expect(parsed?.getHours()).toBe(14)
		expect(parsed?.getMinutes()).toBe(0)
	})

	it('accepts the seconds some browsers append', () => {
		expect(fromDateTimeLocalValue('2026-08-10T14:00:30')?.getSeconds()).toBe(30)
	})

	// The caller must be able to tell "not filled in" from a date, rather than receive an
	// Invalid Date that poisons every comparison downstream.
	it('returns null for an empty or malformed value rather than an Invalid Date', () => {
		expect(fromDateTimeLocalValue('')).toBeNull()
		expect(fromDateTimeLocalValue('   ')).toBeNull()
		expect(fromDateTimeLocalValue('pas une date')).toBeNull()
		expect(fromDateTimeLocalValue('2026-08-10')).toBeNull()
	})
})

describe('isValidInterval', () => {
	const from = new Date(2026, 7, 10, 14, 0)
	const to = new Date(2026, 7, 10, 16, 0)

	it('accepts a well-ordered interval', () => {
		expect(isValidInterval(from, to)).toBe(true)
	})

	// Refused before sending: the server refuses it too, but a round-trip to learn what
	// the form could have said immediately is a worse experience and a wasted read.
	it('refuses an inverted or empty one', () => {
		expect(isValidInterval(to, from)).toBe(false)
		expect(isValidInterval(from, from)).toBe(false)
	})

	it('refuses a half-filled form', () => {
		expect(isValidInterval(from, null)).toBe(false)
		expect(isValidInterval(null, to)).toBe(false)
	})
})

// The field-supervision detail page's `from`/`to` search params.
