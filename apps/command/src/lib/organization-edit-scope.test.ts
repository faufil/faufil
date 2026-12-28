import { describe, expect, it } from 'vitest'

import { canEditOrganizationEntity } from './organization-edit-scope'

// One case per Operation Role, and one with another Organization's Moyen.
describe('canEditOrganizationEntity', () => {
	it('lets an Admin edit a Moyen of another Organization', () => {
		expect(canEditOrganizationEntity({ role: 'ADMIN', organizationId: 'org-a' }, 'org-b')).toBe(
			true,
		)
	})

	it('lets an Éditeur edit a Moyen of their own Organization only', () => {
		const editor = { role: 'EDITOR' as const, organizationId: 'org-a' }
		expect(canEditOrganizationEntity(editor, 'org-a')).toBe(true)
		expect(canEditOrganizationEntity(editor, 'org-b')).toBe(false)
	})

	it('never lets a Membre, an Acteur or an Observateur edit', () => {
		for (const role of ['MEMBER', 'ACTEUR', 'OBSERVER'] as const) {
			expect(canEditOrganizationEntity({ role, organizationId: 'org-a' }, 'org-a')).toBe(false)
		}
	})

	it('is false for an Éditeur without an Organization, and without a membership', () => {
		expect(canEditOrganizationEntity({ role: 'EDITOR', organizationId: null }, 'org-a')).toBe(false)
		expect(canEditOrganizationEntity(null, 'org-a')).toBe(false)
	})
})
