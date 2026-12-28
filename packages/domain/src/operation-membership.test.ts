import { describe, expect, it } from 'vitest'

import { isMemberLevelOperationRole } from './operation-membership'

// ACTEUR has full MEMBER parity on field-facing gates; this predicate is
// the single source of truth the door-resolving guards branch on.
describe('isMemberLevelOperationRole', () => {
	it('is true for MEMBER and ACTEUR', () => {
		expect(isMemberLevelOperationRole('MEMBER')).toBe(true)
		expect(isMemberLevelOperationRole('ACTEUR')).toBe(true)
	})

	it('is false for ADMIN, EDITOR, OBSERVER, and no role', () => {
		expect(isMemberLevelOperationRole('ADMIN')).toBe(false)
		expect(isMemberLevelOperationRole('EDITOR')).toBe(false)
		expect(isMemberLevelOperationRole('OBSERVER')).toBe(false)
		expect(isMemberLevelOperationRole(null)).toBe(false)
		expect(isMemberLevelOperationRole(undefined)).toBe(false)
	})
})
