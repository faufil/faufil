import { makeAlert, mockState, render, shown, texts } from './AlertsScreen.test-harness'

describe('AlertsScreen, nothing in progress', () => {
	it('says so, says what arrives here, and that the phone rings', async () => {
		const { renderer } = await render({ alerts: [] })
		const out = texts(renderer)
		expect(out).toContain('Aucune alerte en cours')
		expect(out).toContain('Les SOS et les Check-in manqués arrivent ici.')
		expect(out).toContain('Ce téléphone sonne même en silencieux.')
		expect(out).toContain('Veille du massif')
	})

	it('still shows the Alertes that ended recently', async () => {
		const { renderer } = await render({
			alerts: [makeAlert({ cause: 'signal_lost', state: 'closed', closeReason: 'news_received' })],
		})
		const out = texts(renderer)
		expect(out).toContain('Aucune alerte en cours')
		expect(out).toContain('Terminées récemment')
		expect(out).toContain('Alpha 1 · nouvelles reçues')
	})

	it('puts the muted card on top when an Alerte may stay silent', async () => {
		mockState.ringer = { kind: 'muted', action: null }
		const { renderer } = await render({ alerts: [] })
		expect(shown(renderer, 'alerts-ringer-muted')).toBe(true)
		expect(shown(renderer, 'alerts-ringer-rings')).toBe(false)
	})

	it('never says « Aucune alerte en cours » when the Liaison is lost', async () => {
		const updatedAt = new Date(2026, 11, 27, 20, 41)
		const { renderer } = await render({ alerts: [], liaisonLost: true, updatedAt })
		const out = texts(renderer)
		expect(out).not.toContain('Aucune alerte en cours')
		expect(out).not.toContain('Ce téléphone sonne')
		expect(out).toContain('Pas de nouvelles du serveur')
		expect(out).toContain('Dernière mise à jour à 20:41')
	})

	it('keeps the Alertes already known when the Liaison is lost', async () => {
		const { renderer } = await render({ liaisonLost: true })
		expect(texts(renderer)).toContain('Pas de nouvelles du serveur')
		expect(shown(renderer, 'alert-row-a1')).toBe(true)
	})
})
