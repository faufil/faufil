import { knownIds, newSosSince } from './new-sos'

const row = (id: string, cause: 'sos' | 'battery_low' | 'check_in_missed', extra = {}) => ({
	id,
	cause,
	state: 'open' as const,
	openedAt: new Date('2026-12-27T10:00:00Z'),
	...extra,
})

describe('newSosSince', () => {
	it('keeps only a SOS in progress that was not listed and is not on screen', () => {
		const known = knownIds([row('old', 'sos')])
		const alerts = [
			row('old', 'sos'),
			row('shown', 'sos'),
			row('battery', 'battery_low'),
			row('doubt', 'check_in_missed'),
			row('closed', 'sos', { state: 'closed' }),
			row('new', 'sos'),
		]

		expect(newSosSince(alerts, known, 'shown').map((alert) => alert.id)).toEqual(['new'])
	})

	it('puts the newest first', () => {
		const alerts = [
			row('a', 'sos', { openedAt: new Date('2026-12-27T10:00:00Z') }),
			row('b', 'sos', { openedAt: new Date('2026-12-27T10:05:00Z') }),
		]

		expect(newSosSince(alerts, new Set(), null).map((alert) => alert.id)).toEqual(['b', 'a'])
	})
})
