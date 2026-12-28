import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { OperationRow } from './dialogs'

vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useQuery: () => ({ data: [] }),
	useQueryClient: () => ({}),
}))

function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))

const { I18nextProvider } = await import('react-i18next')
const { AlertSettingsCards } = await import('./parametres-alertes-cards')
const { NO_MOVEMENT_DETECTION_AVAILABLE } = await import('./no-movement-setting-rows')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderCards(status: OperationRow['status']) {
	render(
		<I18nextProvider i18n={i18n}>
			<AlertSettingsCards operation={{ id: 'operation', status } as OperationRow} members={[]} />
		</I18nextProvider>,
	)
}

const HINT =
	/s'ils sont activés, apparaîtront dans l'App Terrain quand l'Opération sera « Ouverte »/

describe('AlertSettingsCards', () => {
	// A closed Operation shows its values instead (parametres-alertes-values.tsx).
	it('says when SOS and Sortie en solo appear while the Operation is in preparation', () => {
		renderCards('PREPARING')
		expect(screen.getByText(HINT)).toBeTruthy()
	})

	it('says nothing once the Operation is ACTIVE', () => {
		renderCards('ACTIVE')
		expect(screen.queryByText(HINT)).toBeNull()
	})

	// The delays only exist while the feature is on; the battery level always does.
	it.each([
		[false, 0],
		[true, 3],
	])('with Sortie en solo %s shows %s delay fields', (soloOutingEnabled, count) => {
		render(
			<I18nextProvider i18n={i18n}>
				<AlertSettingsCards
					operation={
						{
							id: 'operation',
							status: 'ACTIVE',
							soloOutingEnabled,
							soloCheckInIntervalMinutes: 30,
							soloGraceMinutes: 5,
							soloSignalLostMinutes: 15,
							batteryLowThresholdPercent: 20,
						} as OperationRow
					}
					members={[]}
				/>
			</I18nextProvider>,
		)
		const delays = ['Check-in toutes les', 'Délai de grâce', 'Alerte sans position depuis']
		expect(delays.filter((label) => screen.queryByLabelText(label))).toHaveLength(count)
		expect(screen.getByLabelText('Signaler une batterie sous')).toBeTruthy()
	})

	// The Field app does not report motion yet, so the setting stays hidden, even on
	// an Operation where it was turned on.
	it.skipIf(NO_MOVEMENT_DETECTION_AVAILABLE)(
		'hides the detection and its delay, even when the Operation has it on',
		() => {
			render(
				<I18nextProvider i18n={i18n}>
					<AlertSettingsCards
						operation={
							{
								id: 'operation',
								status: 'ACTIVE',
								soloOutingEnabled: true,
								soloNoMovementEnabled: true,
								soloNoMovementMinutes: 15,
							} as OperationRow
						}
						members={[]}
					/>
				</I18nextProvider>,
			)
			expect(screen.queryByRole('switch', { name: "Détecter l'immobilité" })).toBeNull()
			expect(screen.queryByLabelText('Immobile depuis')).toBeNull()
		},
	)
})
