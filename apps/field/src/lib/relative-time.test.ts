import { formatRelativeTimeSince } from './relative-time'

describe('formatRelativeTimeSince', () => {
	it('reports whole seconds under a minute', () => {
		const since = new Date('2026-07-27T10:00:00Z')
		const now = new Date('2026-07-27T10:00:45Z')
		expect(formatRelativeTimeSince(since, now)).toEqual({ unit: 'seconds', seconds: 45 })
	})

	it('reports whole minutes from 60s onward', () => {
		const since = new Date('2026-07-27T10:00:00Z')
		const now = new Date('2026-07-27T10:02:30Z')
		expect(formatRelativeTimeSince(since, now)).toEqual({ unit: 'minutes', minutes: 2 })
	})

	it('clamps a future `since` (clock skew) to zero elapsed seconds rather than going negative', () => {
		const since = new Date('2026-07-27T10:00:05Z')
		const now = new Date('2026-07-27T10:00:00Z')
		expect(formatRelativeTimeSince(since, now)).toEqual({ unit: 'seconds', seconds: 0 })
	})
})
