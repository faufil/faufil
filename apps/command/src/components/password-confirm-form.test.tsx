import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { PasswordConfirmForm } from './password-confirm-form'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

// This is the form previously copied identically into
// EnableTwoFactorFlow/DisableTwoFactorFlow/RegenerateBackupCodesFlow, with no
// unit test of its own anywhere. `onConfirm` stands in for the three distinct
// server calls it used to inline.
describe('PasswordConfirmForm', () => {
	it('refuses an empty password without calling onConfirm', async () => {
		const user = userEvent.setup()
		const onConfirm = vi.fn()
		render(withI18n(<PasswordConfirmForm onConfirm={onConfirm} submitLabel="Continuer" />))

		await user.click(screen.getByRole('button', { name: 'Continuer' }))

		expect(onConfirm).not.toHaveBeenCalled()
		expect(await screen.findByText('Le mot de passe est requis')).toBeTruthy()
	})

	it('shows the server error onConfirm returns', async () => {
		const user = userEvent.setup()
		const onConfirm = vi.fn().mockResolvedValue('Mot de passe incorrect')
		render(withI18n(<PasswordConfirmForm onConfirm={onConfirm} submitLabel="Continuer" />))

		await user.type(screen.getByLabelText('Confirmez avec votre mot de passe'), 'hunter2')
		await user.click(screen.getByRole('button', { name: 'Continuer' }))

		expect(await screen.findByText('Mot de passe incorrect')).toBeTruthy()
		expect(onConfirm).toHaveBeenCalledWith('hunter2')
	})

	it('disables the submit button while the request is in flight', async () => {
		const user = userEvent.setup()
		let resolveConfirm: (error: string | undefined) => void = () => {}
		const onConfirm = vi.fn(
			() =>
				new Promise<string | undefined>((resolve) => {
					resolveConfirm = resolve
				}),
		)
		render(withI18n(<PasswordConfirmForm onConfirm={onConfirm} submitLabel="Continuer" />))

		await user.type(screen.getByLabelText('Confirmez avec votre mot de passe'), 'hunter2')
		await user.click(screen.getByRole('button', { name: 'Continuer' }))

		expect((screen.getByRole('button', { name: 'Continuer' }) as HTMLButtonElement).disabled).toBe(
			true,
		)
		resolveConfirm(undefined)
		await waitFor(() =>
			expect(
				(screen.getByRole('button', { name: 'Continuer' }) as HTMLButtonElement).disabled,
			).toBe(false),
		)
	})
})
