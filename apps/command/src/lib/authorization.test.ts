import { describe, expect, it } from 'vitest'

import { isOrgAdmin, isReadOnlyRole } from './authorization'

// The single derivation every workspace panel's
// write affordance now consumes instead of re-testing `role === 'OBSERVER'`
// itself.
describe('isReadOnlyRole', () => {
	it('is true for OBSERVER', () => {
		expect(isReadOnlyRole('OBSERVER')).toBe(true)
	})

	it('is false for every writing role', () => {
		expect(isReadOnlyRole('ADMIN')).toBe(false)
		expect(isReadOnlyRole('EDITOR')).toBe(false)
		expect(isReadOnlyRole('MEMBER')).toBe(false)
		expect(isReadOnlyRole('ACTEUR')).toBe(false)
	})

	it('is false when the caller has no membership yet', () => {
		expect(isReadOnlyRole(null)).toBe(false)
		expect(isReadOnlyRole(undefined)).toBe(false)
	})
})

// Calques CRUD is Admin-only, narrower than canManageOrg's
// Admin-or-Editor gate.
describe('isOrgAdmin', () => {
	it('is true only for ADMIN', () => {
		expect(isOrgAdmin('ADMIN')).toBe(true)
		expect(isOrgAdmin('EDITOR')).toBe(false)
		expect(isOrgAdmin('MEMBER')).toBe(false)
	})

	it('is false when the caller has no Organization Role yet', () => {
		expect(isOrgAdmin(null)).toBe(false)
		expect(isOrgAdmin(undefined)).toBe(false)
	})
})
