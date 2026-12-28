import { resolveMessageTargetLabel } from './message-target-label'

describe('resolveMessageTargetLabel (the tab is the audience, except organization)', () => {
	it('returns no pill for an "operation" target — the "Tous" tab already says it', () => {
		expect(
			resolveMessageTargetLabel({ targetType: 'operation' }, { organizationName: 'Secours Val' }),
		).toBeNull()
	})

	it('returns no pill for a "team" target — the "Mon équipe" tab already says it', () => {
		expect(
			resolveMessageTargetLabel({ targetType: 'team' }, { organizationName: 'Secours Val' }),
		).toBeNull()
	})

	it('returns no pill for an "asset" target — the "Coordinateur" tab already says it', () => {
		expect(
			resolveMessageTargetLabel({ targetType: 'asset' }, { organizationName: 'Secours Val' }),
		).toBeNull()
	})

	it('returns the Organization’s name as a pill for an "organization" target, folded into "Tous"', () => {
		expect(
			resolveMessageTargetLabel(
				{ targetType: 'organization' },
				{ organizationName: 'Secours Val' },
			),
		).toBe('Secours Val')
	})

	it('falls back to null while the Organization name is not yet known', () => {
		expect(
			resolveMessageTargetLabel({ targetType: 'organization' }, { organizationName: null }),
		).toBeNull()
	})
})
