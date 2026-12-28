import { createI18nInstance } from '@faufil/i18n'
import { TRPCClientError } from '@trpc/client'
import { describe, expect, it } from 'vitest'

import { mutationErrorMessage } from './mutation-error-message'

// The refusal to take the Admin role from the only Admin says so, in the toast.
function onlyAdmin(scope: string) {
	return new TRPCClientError('only admin', {
		result: {
			error: { code: -32009, message: 'x', data: { code: 'CONFLICT', onlyAdmin: { scope } } },
		} as never,
	})
}

describe('mutationErrorMessage for the only Admin', () => {
	const i18n = createI18nInstance('fr')
	const t = i18n.t.bind(i18n)

	it('names the Organization or the Operation', () => {
		expect(mutationErrorMessage(onlyAdmin('organization'), t)).toBe(
			"Il n'y a pas d'autre Admin dans cette organisation. Donnez d'abord ce rôle à une autre personne.",
		)
		expect(mutationErrorMessage(onlyAdmin('operation'), t)).toBe(
			"Il n'y a pas d'autre Admin dans cette opération. Donnez d'abord ce rôle à une autre personne.",
		)
	})

	it('ignores an unknown scope', () => {
		expect(mutationErrorMessage(onlyAdmin('team'), t)).toBe('Une erreur est survenue. Réessayez.')
	})
})
