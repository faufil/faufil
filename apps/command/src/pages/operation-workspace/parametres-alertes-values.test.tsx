import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { OperationRow } from './dialogs'

let responders: { userId: string; name: string }[] = []
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: responders }) }))
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))

const { I18nextProvider } = await import('react-i18next')
const { AlertSettingsValues } = await import('./parametres-alertes-values')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const operation = {
	id: 'operation',
	status: 'CLOSED',
	sosEnabled: true,
	soloOutingEnabled: true,
	soloCheckInIntervalMinutes: 60,
	soloGraceMinutes: 5,
	soloSignalLostMinutes: 30,
	soloNoMovementEnabled: false,
	soloNoMovementMinutes: 15,
	batteryLowThresholdPercent: 20,
} as OperationRow

function rows(op: OperationRow) {
	render(
		<I18nextProvider i18n={i18n}>
			<AlertSettingsValues operation={op} />
		</I18nextProvider>,
	)
	return screen
		.getAllByRole('term')
		.map((term) => `${term.textContent} = ${term.nextSibling?.textContent}`)
}

// design-refs/2280, 06-operation-cloturee: the settings in their order, as values.
describe('AlertSettingsValues', () => {
	it('reads every setting as a value, with no control', () => {
		responders = [
			{ userId: 'a', name: 'Claire Vernet' },
			{ userId: 'b', name: 'Bastien Oller' },
		]
		expect(rows(operation)).toEqual([
			"Responsables d'alerte = Claire Vernet, Bastien Oller",
			'Bouton SOS = Activé',
			'Sortie en solo = Activée',
			'Check-in toutes les = 60 min',
			'Délai de grâce = 5 min',
			'Alerte sans position depuis = 30 min',
			'Signaler une batterie sous = 20 %',
		])
		expect(screen.queryByRole('switch')).toBeNull()
		expect(screen.queryByRole('textbox')).toBeNull()
	})

	it('leaves out the delays of a switched-off Sortie en solo', () => {
		responders = []
		expect(rows({ ...operation, sosEnabled: false, soloOutingEnabled: false })).toEqual([
			"Responsables d'alerte = Aucun",
			'Bouton SOS = Désactivé',
			'Sortie en solo = Désactivée',
			'Signaler une batterie sous = 20 %',
		])
	})
})
