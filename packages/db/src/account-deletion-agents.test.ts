import { describe, expect, it } from 'vitest'

import { type MembershipRow, findBlockingOrganizations } from './account-deletion'

function member(overrides: Partial<MembershipRow> & { userId: string }): MembershipRow {
	return {
		organizationId: 'org-1',
		organizationName: 'Secours du Val',
		organizationRole: 'MEMBER',
		membershipStatus: 'ACTIVE',
		isAgent: false,
		...overrides,
	}
}

const LEAVING = 'user-leaving'

// An Agent never satisfies the rule, but it still counts as "another member".
describe('findBlockingOrganizations and Agents', () => {
	it('blocks a human Admin when the only other Admin is an Agent', () => {
		const blocking = findBlockingOrganizations(
			[
				member({ userId: LEAVING, organizationRole: 'ADMIN' }),
				member({ userId: 'agent-1', organizationRole: 'ADMIN', isAgent: true }),
				member({ userId: 'user-editor', organizationRole: 'EDITOR' }),
			],
			LEAVING,
		)
		expect(blocking).toEqual([{ organizationId: 'org-1', name: 'Secours du Val' }])
	})

	it('blocks a human Admin who is alone with an Agent Admin', () => {
		expect(
			findBlockingOrganizations(
				[
					member({ userId: LEAVING, organizationRole: 'ADMIN' }),
					member({ userId: 'agent-1', organizationRole: 'ADMIN', isAgent: true }),
				],
				LEAVING,
			),
		).toHaveLength(1)
	})

	it('allows the Admin to leave once the Agent is gone', () => {
		expect(
			findBlockingOrganizations([member({ userId: LEAVING, organizationRole: 'ADMIN' })], LEAVING),
		).toEqual([])
	})

	it('allows one of two human Admins to leave, whatever the Agents', () => {
		expect(
			findBlockingOrganizations(
				[
					member({ userId: LEAVING, organizationRole: 'ADMIN' }),
					member({ userId: 'user-other', organizationRole: 'ADMIN' }),
					member({ userId: 'agent-1', organizationRole: 'ADMIN', isAgent: true }),
				],
				LEAVING,
			),
		).toEqual([])
	})

	it('never blocks an Agent Admin from leaving', () => {
		expect(
			findBlockingOrganizations(
				[
					member({ userId: LEAVING, organizationRole: 'ADMIN', isAgent: true }),
					member({ userId: 'user-human', organizationRole: 'ADMIN' }),
				],
				LEAVING,
			),
		).toEqual([])
	})
})
