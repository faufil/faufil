import { operationRoleSchema } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { roleLabel } from './role-label'

describe('roleLabel', () => {
	it('gives the French name the interface shows', () => {
		expect(roleLabel('MEMBER')).toBe('Membre')
		expect(roleLabel('EDITOR')).toBe('Éditeur')
		expect(roleLabel('OBSERVER')).toBe('Observateur')
	})

	it('has a French name for every role, never the code nor a missing key', () => {
		for (const role of operationRoleSchema.options) {
			const label = roleLabel(role)
			expect(label).not.toBe(role)
			expect(label).not.toContain('common.role')
		}
	})
})
