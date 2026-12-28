import { describe, expect, it } from 'vitest'

import {
	apiKeyHasPermission,
	apiKeyInviteTiers,
	permissionToStatement,
	statementToPermissions,
} from './instance-api-key'

describe('instance API key permissions', () => {
	it('round-trips a permission through Better Auth statement shape', () => {
		const statement = permissionToStatement('provisioningInvite:create:TRIAL')
		expect(statement).toEqual({ provisioningInvite: ['create:TRIAL'] })
		expect(statementToPermissions(statement)).toEqual(['provisioningInvite:create:TRIAL'])
	})

	it('grants only the exact permission, never a sibling or a wildcard', () => {
		const statement = permissionToStatement('provisioningInvite:create:TRIAL')
		expect(apiKeyHasPermission(statement, 'provisioningInvite:create:TRIAL')).toBe(true)
		expect(apiKeyHasPermission(statement, 'provisioningInvite:create:PAID')).toBe(false)
		expect(apiKeyHasPermission(statement, 'provisioningInvite:create')).toBe(false)
		expect(
			apiKeyHasPermission({ provisioningInvite: ['*'] }, 'provisioningInvite:create:TRIAL'),
		).toBe(false)
		expect(apiKeyHasPermission(null, 'provisioningInvite:create:TRIAL')).toBe(false)
	})

	it('lists the Tiers a key may issue invitations for, ignoring other permissions', () => {
		expect(
			apiKeyInviteTiers({
				provisioningInvite: ['create:TRIAL', 'create:FREE'],
				other: ['create:PAID'],
			}),
		).toEqual(['TRIAL', 'FREE'])
		expect(apiKeyInviteTiers(null)).toEqual([])
	})
})
