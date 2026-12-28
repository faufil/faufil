import { describe, expect, it } from 'vitest'

import { teamAvailability } from './team-availability'

const statuses = [{ id: 'ok', code: 'available' as const }]
const roster = [
	{ teamId: 'a', statusId: 'ok' },
	{ teamId: 'a', statusId: null },
	{ teamId: null, statusId: 'ok' },
]

describe('teamAvailability', () => {
	it('counts the Moyens of one Team only', () => {
		expect(teamAvailability(roster, 'a', statuses)).toEqual({ available: 1, total: 2 })
	})

	it('counts the Moyens without a Team', () => {
		expect(teamAvailability(roster, null, statuses)).toEqual({ available: 1, total: 1 })
	})
})
