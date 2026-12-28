import { describe, expect, it } from 'vitest'

import {
	MAX_SUPERVISION_INTERVAL_MS,
	describeInterval,
	supervisionIntervalSchema,
} from './supervision-interval'

const from = new Date('2026-08-10T14:00:00.000Z')
const to = new Date('2026-08-10T16:00:00.000Z')

// The window could only ever mean "the last N hours", which made the one gesture
// supervision exists for impossible: "yesterday between 14:00 and 16:00, show me".
describe('supervisionIntervalSchema', () => {
	it('accepts a past interval with both bounds set', () => {
		expect(supervisionIntervalSchema.parse({ from, to })).toEqual({ from, to })
	})

	// Swapping the bounds for the caller would hide a real mistake: an operator who typed
	// the dates the wrong way round would get results and never learn they had.
	it('refuses an inverted interval rather than normalising it', () => {
		expect(supervisionIntervalSchema.safeParse({ from: to, to: from }).success).toBe(false)
	})

	it('refuses an empty interval', () => {
		expect(supervisionIntervalSchema.safeParse({ from, to: from }).success).toBe(false)
	})

	// A read of `positions`, not an export — the cap is what stops a mistyped year from
	// asking for a table scan.
	it('caps the width so a mistyped year cannot ask for everything', () => {
		const justUnder = new Date(from.getTime() + MAX_SUPERVISION_INTERVAL_MS)
		const justOver = new Date(from.getTime() + MAX_SUPERVISION_INTERVAL_MS + 1)

		expect(supervisionIntervalSchema.safeParse({ from, to: justUnder }).success).toBe(true)
		expect(supervisionIntervalSchema.safeParse({ from, to: justOver }).success).toBe(false)
	})
})

// The schema is a tRPC *input* and the repo has no data transformer, so the
// client sends ISO **strings**, not `Date`s. These cross the serialisation boundary the
// in-process `createCaller` tests never touch — the exact gap that shipped a 400 to prod.
describe('supervisionIntervalSchema over the wire', () => {
	// The literal payload the browser emits (see the issue).
	const fromIso = '2026-08-11T06:19:47.703Z'
	const toIso = '2026-08-11T12:19:47.703Z'

	it('coerces the ISO string form the client actually sends into Dates', () => {
		const parsed = supervisionIntervalSchema.parse({ from: fromIso, to: toIso })
		expect(parsed.from).toBeInstanceOf(Date)
		expect(parsed.to).toBeInstanceOf(Date)
		expect(parsed.from.toISOString()).toBe(fromIso)
		expect(parsed.to.toISOString()).toBe(toIso)
	})

	it('applies the refinements after coercion — an inverted string interval is still refused', () => {
		expect(supervisionIntervalSchema.safeParse({ from: toIso, to: fromIso }).success).toBe(false)
	})

	it('applies the 7-day cap after coercion — a too-wide string interval is still refused', () => {
		const wide = new Date(Date.parse(fromIso) + MAX_SUPERVISION_INTERVAL_MS + 1).toISOString()
		expect(supervisionIntervalSchema.safeParse({ from: fromIso, to: wide }).success).toBe(false)
	})

	it('rejects an unparseable string rather than passing an Invalid Date to SQL', () => {
		expect(supervisionIntervalSchema.safeParse({ from: 'pas-une-date', to: toIso }).success).toBe(
			false,
		)
	})
})

// The registry is the trace of "who consulted whose precise position, and over what
// period" — a description that loses the period degrades it.
describe('describeInterval', () => {
	it('writes both bounds, unambiguous about the timezone', () => {
		expect(describeInterval({ from, to })).toBe(
			'2026-08-10T14:00:00.000Z → 2026-08-10T16:00:00.000Z',
		)
	})

	// « fenêtre 6h » never had to say: it was implicitly "up to now". A reader of the
	// registry months later has no other way to know what was actually looked at.
	it('does not collapse the interval back into a duration', () => {
		expect(describeInterval({ from, to })).not.toMatch(/\b2\s?h\b/)
	})
})
