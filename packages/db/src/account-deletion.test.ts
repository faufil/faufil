import { describe, expect, it } from 'vitest'

import { type MembershipRow, findBlockingOrganizations } from './account-deletion'

// The last-Admin rule, exercised on rows alone. The role read is
// `organizationRole` (Faufil's own column), never Better Auth's built-in
// `role`, which holds 'owner' for whoever created the Organization and is unused here.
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

describe('findBlockingOrganizations', () => {
	it('blocks the only Admin of an Organization that has other members', () => {
		const blocking = findBlockingOrganizations(
			[
				member({ userId: LEAVING, organizationRole: 'ADMIN' }),
				member({ userId: 'user-other', organizationRole: 'EDITOR' }),
			],
			LEAVING,
		)

		expect(blocking).toEqual([{ organizationId: 'org-1', name: 'Secours du Val' }])
	})

	// The sole-member exception: there is nobody to strand, so the account is not held
	// hostage. The Organization is left as a shell for operator cleanup.
	it('allows the only Admin who is also the only member', () => {
		expect(
			findBlockingOrganizations([member({ userId: LEAVING, organizationRole: 'ADMIN' })], LEAVING),
		).toEqual([])
	})

	it('allows an Admin when another Admin remains', () => {
		expect(
			findBlockingOrganizations(
				[
					member({ userId: LEAVING, organizationRole: 'ADMIN' }),
					member({ userId: 'user-other', organizationRole: 'ADMIN' }),
				],
				LEAVING,
			),
		).toEqual([])
	})

	it('allows a non-Admin regardless of who else is there', () => {
		expect(
			findBlockingOrganizations(
				[
					member({ userId: LEAVING, organizationRole: 'EDITOR' }),
					member({ userId: 'user-other', organizationRole: 'ADMIN' }),
				],
				LEAVING,
			),
		).toEqual([])
	})

	// States this consequence outright: only ACTIVE `auth_members` count as
	// "other members". A sole Admin whose only company is a suspended or removed
	// membership is treated as a sole member, and may leave.
	it('ignores non-ACTIVE memberships when counting the others', () => {
		expect(
			findBlockingOrganizations(
				[
					member({ userId: LEAVING, organizationRole: 'ADMIN' }),
					member({ userId: 'user-other', membershipStatus: 'REMOVED' }),
					member({ userId: 'user-third', membershipStatus: 'SUSPENDED' }),
				],
				LEAVING,
			),
		).toEqual([])
	})

	it('ignores the leaving user’s own non-ACTIVE membership', () => {
		expect(
			findBlockingOrganizations(
				[
					member({ userId: LEAVING, organizationRole: 'ADMIN', membershipStatus: 'REMOVED' }),
					member({ userId: 'user-other', organizationRole: 'MEMBER' }),
				],
				LEAVING,
			),
		).toEqual([])
	})

	it('reports every blocking Organization, and only those', () => {
		const blocking = findBlockingOrganizations(
			[
				// Blocks: sole Admin, others present.
				member({ userId: LEAVING, organizationRole: 'ADMIN' }),
				member({ userId: 'user-other', organizationRole: 'MEMBER' }),
				// Does not block: a co-Admin remains.
				member({ userId: LEAVING, organizationId: 'org-2', organizationRole: 'ADMIN' }),
				member({ userId: 'user-other', organizationId: 'org-2', organizationRole: 'ADMIN' }),
				// Does not block: sole member.
				member({
					userId: LEAVING,
					organizationId: 'org-3',
					organizationName: 'Solo',
					organizationRole: 'ADMIN',
				}),
			],
			LEAVING,
		)

		expect(blocking).toEqual([{ organizationId: 'org-1', name: 'Secours du Val' }])
	})

	it('is empty for a user with no memberships at all', () => {
		expect(findBlockingOrganizations([], LEAVING)).toEqual([])
	})
})
