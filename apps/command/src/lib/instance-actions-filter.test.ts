import { describe, expect, it } from 'vitest'

import {
	DEFAULT_ACTIONS_FILTER,
	SESSION_START_CODES,
	splitAuthorName,
	toActionsQuery,
} from './instance-actions-filter'

const NOW = new Date(2026, 11, 25, 10, 30)

// (mockup admin-10) — the filters of Journal, Actions.
describe('toActionsQuery', () => {
	it('starts on today, with the session starts hidden', () => {
		expect(toActionsQuery(DEFAULT_ACTIONS_FILTER, NOW)).toEqual({
			filter: { from: new Date(2026, 11, 25) },
			excludeCodes: [...SESSION_START_CODES],
		})
	})

	it('sends the search, the type, the severity and a rolling period', () => {
		const query = toActionsQuery(
			{ q: '  SOS ', kind: 'system', level: '3', period: '7d', hideSessions: false },
			NOW,
		)
		expect(query).toEqual({
			filter: {
				q: 'SOS',
				kinds: ['system'],
				levels: ['3'],
				from: new Date(NOW.getTime() - 7 * 24 * 3600 * 1000),
			},
			excludeCodes: undefined,
		})
	})

	it('sends no filter at all for the whole period', () => {
		const query = toActionsQuery({ ...DEFAULT_ACTIONS_FILTER, period: 'all', hideSessions: false })
		expect(query).toEqual({ filter: undefined, excludeCodes: undefined })
	})
})

describe('splitAuthorName', () => {
	it('splits the name off the start of the text', () => {
		expect(splitAuthorName('Agent debug est entré', 'Agent debug')).toEqual([
			'Agent debug',
			' est entré',
		])
	})

	it('gives nothing when the text does not start with the name', () => {
		expect(splitAuthorName('André a retiré Agent debug', 'Agent debug')).toBeNull()
		expect(splitAuthorName('Texte', null)).toBeNull()
	})
})
