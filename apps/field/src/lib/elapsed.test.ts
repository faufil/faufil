import { formatElapsedSince } from './elapsed'

describe('formatElapsedSince', () => {
	it('reports whole minutes under an hour', () => {
		const start = new Date('2026-07-27T10:00:00Z')
		const now = new Date('2026-07-27T10:32:00Z')
		expect(formatElapsedSince(start, now)).toEqual({ unit: 'minutes', minutes: 32 })
	})

	it('reports hours and remainder minutes from 1h up to (not including) 24h', () => {
		const start = new Date('2026-07-27T10:00:00Z')
		const now = new Date('2026-07-27T12:15:00Z')
		expect(formatElapsedSince(start, now)).toEqual({ unit: 'hoursMinutes', hours: 2, minutes: 15 })
	})

	it('reports whole days from 24h onward', () => {
		const start = new Date('2026-07-25T10:00:00Z')
		const now = new Date('2026-07-27T14:00:00Z')
		expect(formatElapsedSince(start, now)).toEqual({ unit: 'days', days: 2 })
	})

	it('clamps a future startedAt (clock skew) to zero elapsed minutes rather than going negative', () => {
		const start = new Date('2026-07-27T10:05:00Z')
		const now = new Date('2026-07-27T10:00:00Z')
		expect(formatElapsedSince(start, now)).toEqual({ unit: 'minutes', minutes: 0 })
	})
})
