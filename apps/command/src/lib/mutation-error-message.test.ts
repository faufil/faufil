import { createI18nInstance } from '@faufil/i18n'
import { TRPCClientError } from '@trpc/client'
import { describe, expect, it } from 'vitest'

import { mutationErrorMessage } from './mutation-error-message'

function trpcError(message: string, data: Record<string, unknown>) {
	return new TRPCClientError(message, {
		result: { error: { code: -32009, message, data } } as never,
	})
}

describe('mutationErrorMessage', () => {
	const i18n = createI18nInstance('fr')
	const t = i18n.t.bind(i18n)

	it('names how many objects still use a type', () => {
		const error = (kind: string, count: number) =>
			trpcError('used', { code: 'CONFLICT', typeInUse: { kind, count } })
		expect(mutationErrorMessage(error('poi', 3), t)).toBe('Ce type est utilisé par 3 POI.')
		expect(mutationErrorMessage(error('zone', 1), t)).toBe('Ce type est utilisé par 1 Zone.')
		expect(mutationErrorMessage(error('asset', 2), t)).toBe('Ce type est utilisé par 2 Moyens.')
	})

	it('says a tag is taken', () => {
		expect(mutationErrorMessage(trpcError('TAG_TAKEN', { code: 'CONFLICT' }), t)).toBe(
			'Ce sigle est déjà pris.',
		)
	})

	it('falls back to the shared message otherwise', () => {
		expect(mutationErrorMessage(new Error('boom'), t)).toBe('Une erreur est survenue. Réessayez.')
	})
})
