import { describe, expect, it } from 'vitest'

import { extractLastAdminOrganizations, isConfirmationArmed } from './account-deletion'

// Nothing about this flow is reversible, so the two things worth
// pinning are what arms the destructive button and how a refusal is told apart from a
// plain failure.
describe('isConfirmationArmed', () => {
	it('arms on the exact word', () => {
		expect(isConfirmationArmed('SUPPRIMER', 'SUPPRIMER')).toBe(true)
	})

	it('stays disarmed on a prefix — a half-typed word is not a decision', () => {
		expect(isConfirmationArmed('SUPPRIM', 'SUPPRIMER')).toBe(false)
		expect(isConfirmationArmed('', 'SUPPRIMER')).toBe(false)
	})

	it('stays disarmed on anything else, however close', () => {
		expect(isConfirmationArmed('SUPPRIMERR', 'SUPPRIMER')).toBe(false)
		expect(isConfirmationArmed('DELETE', 'SUPPRIMER')).toBe(false)
	})

	// The typed word exists to make the gesture deliberate, not to test transcription:
	// stray whitespace or a keyboard's autocapitalisation must not block a real delete.
	it('ignores case and surrounding whitespace', () => {
		expect(isConfirmationArmed('  supprimer  ', 'SUPPRIMER')).toBe(true)
		expect(isConfirmationArmed('Supprimer', 'SUPPRIMER')).toBe(true)
	})

	it('follows the expected word, so the English locale arms on its own', () => {
		expect(isConfirmationArmed('delete', 'DELETE')).toBe(true)
		expect(isConfirmationArmed('SUPPRIMER', 'DELETE')).toBe(false)
	})
})

describe('extractLastAdminOrganizations', () => {
	it('reads the names the server shipped', () => {
		expect(
			extractLastAdminOrganizations({
				data: {
					lastAdminOrganizations: [
						{ organizationId: 'org-1', name: 'Secours Val' },
						{ organizationId: 'org-2', name: 'Street Medical' },
					],
				},
			}),
		).toEqual(['Secours Val', 'Street Medical'])
	})

	// An ordinary failure — network, 500, anything — carries no such payload and has to
	// fall through to the generic message. Rendering an empty last-Admin banner would
	// tell the user to appoint an Admin somewhere unnamed.
	it('is null for an error that is not a last-Admin refusal', () => {
		expect(extractLastAdminOrganizations(new Error('boom'))).toBeNull()
		expect(extractLastAdminOrganizations({ data: {} })).toBeNull()
		expect(extractLastAdminOrganizations({ data: { lastAdminOrganizations: [] } })).toBeNull()
		expect(extractLastAdminOrganizations(null)).toBeNull()
		expect(extractLastAdminOrganizations(undefined)).toBeNull()
	})

	it('is null when the payload is present but carries no usable name', () => {
		expect(
			extractLastAdminOrganizations({
				data: { lastAdminOrganizations: [{ organizationId: 'x' }] },
			}),
		).toBeNull()
		expect(
			extractLastAdminOrganizations({ data: { lastAdminOrganizations: [{ name: '' }] } }),
		).toBeNull()
	})

	it('keeps the usable names when the payload is partly malformed', () => {
		expect(
			extractLastAdminOrganizations({
				data: { lastAdminOrganizations: [{ name: 'Secours Val' }, { organizationId: 'no-name' }] },
			}),
		).toEqual(['Secours Val'])
	})
})
