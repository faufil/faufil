import { createI18nInstance } from '@faufil/i18n'

import { meStatusDescription } from './me-status-description'

describe('meStatusDescription', () => {
	const i18n = createI18nInstance('fr')
	beforeAll(async () => {
		if (i18n.isInitialized) return
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	})
	const t = i18n.t.bind(i18n)

	it('describes a plain status without a destination', () => {
		expect(meStatusDescription(t, 'available', false)).toBe('Vous pouvez recevoir une mission')
	})

	it('says nothing under a plain status when a destination is shown, nor for a custom one', () => {
		expect(meStatusDescription(t, 'en_route', true)).toBe('')
		expect(meStatusDescription(t, null, false)).toBe('')
	})

	it('always says why the two off-ramps matter', () => {
		expect(meStatusDescription(t, 'unavailable', true)).toBe(
			'La Coordo ne reçoit plus votre position.',
		)
		expect(meStatusDescription(t, 'out_of_service', true)).toBe(
			'Votre Moyen est signalé inutilisable',
		)
	})
})
