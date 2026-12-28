import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'

import { OperationRolesHint } from './operation-roles-hint'

const i18n = createI18nInstance('fr')
const ADMIN_LINE = "Gère toute l'opération"

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderHint() {
	render(
		<I18nextProvider i18n={i18n}>
			<OperationRolesHint />
			<button type="button">Suivant</button>
		</I18nextProvider>,
	)
	return screen.getByRole('button', { name: 'Les rôles' })
}

// Same trigger as HelpHint: focus alone opens nothing.
describe('OperationRolesHint', () => {
	it('lets Tab move past the "?" without opening it', async () => {
		const user = userEvent.setup()
		const trigger = renderHint()

		await user.tab()
		expect(document.activeElement).toBe(trigger)
		await new Promise((resolve) => setTimeout(resolve, 50))
		expect(screen.queryByText(ADMIN_LINE)).toBeNull()
		await user.tab()
		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Suivant' }))
	})

	it('opens with Enter, and Escape closes it without reopening', async () => {
		const user = userEvent.setup()
		const trigger = renderHint()

		await user.tab()
		await user.keyboard('{Enter}')
		expect(await screen.findByText(ADMIN_LINE)).toBeTruthy()

		await user.keyboard('{Escape}')
		await waitFor(() => expect(screen.queryByText(ADMIN_LINE)).toBeNull())
		expect(document.activeElement).toBe(trigger)
		await new Promise((resolve) => setTimeout(resolve, 50))
		expect(screen.queryByText(ADMIN_LINE)).toBeNull()
	})
})
