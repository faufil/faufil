import { describe, expect, it } from 'vitest'

import { capturedAtFromClock, isOlderThanMap, readingsOf } from './place-by-coordinates-model'

describe('capturedAtFromClock', () => {
	const now = new Date(2026, 11, 28, 15, 30)

	it('reads a time of today', () => {
		expect(capturedAtFromClock('15:08', now)).toEqual(new Date(2026, 11, 28, 15, 8))
	})

	it('takes a time later than now as yesterday, since a reading is never in the future', () => {
		expect(capturedAtFromClock('23:50', now)).toEqual(new Date(2026, 11, 27, 23, 50))
	})

	it('refuses an empty or unreadable time', () => {
		expect(capturedAtFromClock('', now)).toBeNull()
		expect(capturedAtFromClock('25:00', now)).toBeNull()
	})
})

describe('isOlderThanMap', () => {
	const at = new Date('2026-12-28T15:08:00Z')

	it('is false without a position on the map', () => {
		expect(isOlderThanMap(at, undefined)).toBe(false)
	})

	it('compares with the time of the position on the map', () => {
		expect(isOlderThanMap(at, new Date('2026-12-28T15:10:00Z'))).toBe(true)
		expect(isOlderThanMap(at, new Date('2026-12-28T15:00:00Z'))).toBe(false)
	})
})

describe('readingsOf', () => {
	it('reads every format when none is imposed', () => {
		const parsed = readingsOf('31T 691763 4956824', 'auto')
		expect(parsed.ok && parsed.readings.map((r) => r.format)).toEqual(['utm'])
	})

	it('only reads the imposed format', () => {
		expect(readingsOf('31T 691763 4956824', 'decimal')).toMatchObject({ ok: false })
	})

	it('gives both readings of a text read two ways', () => {
		const parsed = readingsOf('31 691763 4956824', 'auto')
		expect(parsed.ok && parsed.readings.length).toBe(2)
	})
})
