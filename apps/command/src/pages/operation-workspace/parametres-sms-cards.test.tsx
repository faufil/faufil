import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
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

// The team's number and « SMS entre équipiers », both off by default. Which card shows:
// parametres-sms-cards-visibility.test.tsx.
describe('TeamSmsCards', () => {
	it('saves each change on its own', async () => {
		setSettings({ enabled: true, teammatesEnabled: true })
		renderCards()
		await userEvent.type(screen.getByLabelText('Numéro'), '06 39 98 12 34')
		await userEvent.tab()
		expect(mutateAsync).toHaveBeenLastCalledWith({
			operationId: 'operation',
			number: '+33639981234',
		})
		await userEvent.type(screen.getByLabelText('Nom affiché'), 'Permanence{Enter}')
		expect(mutateAsync).toHaveBeenLastCalledWith({ operationId: 'operation', name: 'Permanence' })
		const [, teammates] = screen.getAllByRole('switch')
		await userEvent.click(teammates as HTMLElement)
		expect(mutateAsync).toHaveBeenLastCalledWith({
			operationId: 'operation',
			teammatesEnabled: false,
		})
	})

	it('saves an emptied name as no name', async () => {
		setSettings({ enabled: true, name: 'Permanence' })
		renderCards()
		await userEvent.clear(screen.getByLabelText('Nom affiché'))
		await userEvent.tab()
		expect(mutateAsync).toHaveBeenLastCalledWith({ operationId: 'operation', name: null })
	})

	it('is read-only when disabled', () => {
		setSettings({ enabled: true, teammatesEnabled: true, number: '+33639981234' })
		renderCards(true)
		for (const control of screen.getAllByRole('switch')) {
			expect((control as HTMLButtonElement).disabled).toBe(true)
		}
		expect((screen.getByLabelText('Numéro') as HTMLInputElement).disabled).toBe(true)
	})
})
