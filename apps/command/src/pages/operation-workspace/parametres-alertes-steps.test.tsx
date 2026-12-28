import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { MemberRow, OperationRow } from './dialogs'

let mockResponders: { userId: string; name: string }[] = []

vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useQuery: () => ({ data: mockResponders }),
	useQueryClient: () => ({}),
}))

function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))

const { I18nextProvider } = await import('react-i18next')
const { AlertSettingsCards } = await import('./parametres-alertes-cards')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

describe('AlertSettingsCards, steps and Responsables', () => {
	// The steps drawn follow the saved delays: the Alert comes after interval + grace.
	it('draws the three steps of a missed check-in from the saved values', () => {
		render(
			<I18nextProvider i18n={i18n}>
				<AlertSettingsCards
					operation={
						{
							id: 'operation',
							status: 'ACTIVE',
							soloOutingEnabled: true,
							soloCheckInIntervalMinutes: 60,
							soloGraceMinutes: 5,
							soloSignalLostMinutes: 30,
							batteryLowThresholdPercent: 20,
						} as OperationRow
					}
					members={[]}
				/>
			</I18nextProvider>,
		)
		const steps = within(screen.getByRole('list', { name: "Étapes d'un check-in manqué" }))
			.getAllByRole('listitem')
			.map((step) => step.textContent)
		expect(steps).toEqual([
			'Check-in demandétoutes les 60 min',
			'Rappelpendant 5 min',
			'Alerteaprès 65 min',
		])
	})

	it('finds a Responsable among 60 Participants by searching', async () => {
		mockResponders = [{ userId: 'user-0', name: 'Personne 0' }]
		const members = Array.from({ length: 60 }, (_, index) => ({
			userId: `user-${index}`,
			userName: index === 42 ? 'Élodie Martin' : `Personne ${index}`,
			userImage: null,
			role: index === 7 ? 'OBSERVER' : 'MEMBER',
		})) as MemberRow[]
		try {
			render(
				<I18nextProvider i18n={i18n}>
					<AlertSettingsCards
						operation={{ id: 'operation', status: 'ACTIVE' } as OperationRow}
						members={members}
					/>
				</I18nextProvider>,
			)
			expect(screen.getByRole('button', { name: 'Retirer Personne 0' })).toBeTruthy()
			await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
			await userEvent.type(screen.getByRole('searchbox'), 'elodie')
			expect(screen.getByRole('button', { name: /Élodie Martin/ })).toBeTruthy()
			expect(screen.queryByRole('button', { name: /Personne 1$/ })).toBeNull()
		} finally {
			mockResponders = []
		}
	})
})
