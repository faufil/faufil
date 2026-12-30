import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { mutateAsync, resetSettings, setSettings } from './team-sms-cards-fake'

vi.mock('@tanstack/react-query', () => import('./team-sms-cards-fake'))
vi.mock('@/lib/trpc', () => import('./team-sms-cards-fake'))

const { I18nextProvider } = await import('react-i18next')
const { TeamSmsCards } = await import('./parametres-sms-cards')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => {
	mutateAsync.mockClear()
	resetSettings()
})

function renderCards(disabled = false) {
	render(
		<I18nextProvider i18n={i18n}>
			<TeamSmsCards operationId="operation" disabled={disabled} />
		</I18nextProvider>,
	)
}

// The App Terrain sends no SMS yet, so a card only shows while its saved setting is on, to turn it off.
describe('TeamSmsCards visibility', () => {
	it('shows nothing while both settings are off', () => {
		renderCards()
		expect(screen.queryByText("Numéro pour les SMS de l'équipe")).toBeNull()
		expect(screen.queryByText('SMS entre équipiers')).toBeNull()
		expect(screen.queryByRole('switch')).toBeNull()
	})

	it('shows only the card whose setting is on', () => {
		setSettings({ teammatesEnabled: true })
		renderCards()
		expect(screen.queryByText("Numéro pour les SMS de l'équipe")).toBeNull()
		expect(screen.getByText('SMS entre équipiers')).toBeTruthy()
		expect(
			screen.getByText("L'App Terrain n'envoie pas encore de SMS. Vous pouvez couper ce réglage."),
		).toBeTruthy()
	})

	it('shows the team number card with its fields while it is on', () => {
		setSettings({ enabled: true })
		renderCards()
		expect(screen.getByText("Numéro pour les SMS de l'équipe")).toBeTruthy()
		expect(screen.getByLabelText('Nom affiché')).toBeTruthy()
		expect(screen.queryByText('SMS entre équipiers')).toBeNull()
	})

	it('hides a card once turning it off is saved', async () => {
		setSettings({ enabled: true, teammatesEnabled: true })
		renderCards()
		const [team] = screen.getAllByRole('switch')
		await userEvent.click(team as HTMLElement)
		expect(mutateAsync).toHaveBeenLastCalledWith({ operationId: 'operation', enabled: false })
		await waitFor(() => expect(screen.queryByText("Numéro pour les SMS de l'équipe")).toBeNull())
		expect(screen.getByText('SMS entre équipiers')).toBeTruthy()
	})

	it('keeps a card whose save fails', async () => {
		setSettings({ teammatesEnabled: true })
		mutateAsync.mockRejectedValueOnce(new Error('offline'))
		renderCards()
		await userEvent.click(screen.getByRole('switch'))
		expect(screen.getByText('SMS entre équipiers')).toBeTruthy()
	})
})
