import { describe, expect, it } from 'vitest'

import { parseQuery } from './parse-query'
import { type PersonRow, type RowsInput, personRows } from './person-rows'

// An Agent's technical address is never shown, nor searched, nor used to tell it apart.
const agent = {
	userId: 'bot',
	userName: 'Agent debug',
	userEmail: 'agent-bot@agent.navis.invalid',
	isAgent: true,
	role: 'EDITOR' as const,
}
const namesake = { userId: 'nora', userName: 'Agent debug', userEmail: 'nora@example.org' }

function rows(organizationMembers: RowsInput['organizationMembers'], text = ''): PersonRow[] {
	return personRows({
		query: parseQuery(text),
		me: { userId: 'claire', email: 'claire@example.org' },
		myOrganizationId: 'org',
		isAdmin: false,
		canAssign: true,
		organizationMembers,
		operationMembers: [],
		operationInvitations: [],
		organizationInvitationEmails: [],
		assignments: [],
		assets: [],
		hiddenAssetIds: new Set(),
		statuses: new Map(),
		now: new Date('2026-12-24T10:00:00Z'),
	}).flatMap((section) => section.rows)
}

describe('personRows: Agents', () => {
	it('an Agent of the Organization shows its Organization Role, not its address', () => {
		const [row] = rows([agent])
		expect(row?.detail).toEqual({ kind: 'agentRole', role: 'EDITOR' })
		expect(row?.avatar).toBe('agent')
		expect(row?.action).toBe('add')
	})

	it('its technical address finds nothing', () => {
		expect(rows([agent], 'navis')).toEqual([])
	})

	it('two lines named alike: the person shows their address, the Agent never does', () => {
		const all = rows([agent, namesake], 'agent')
		const bot = all.find((row) => row.userId === 'bot')
		expect(bot?.disambiguation).toBeNull()
		expect(bot?.detail.kind).toBe('agentRole')
		expect(all.find((row) => row.userId === 'nora')?.detail).toEqual({
			kind: 'email',
			email: 'nora@example.org',
		})
	})
})
