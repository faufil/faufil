import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Changer le mot de passe »: a new password is saved, a wrong current password and
// a too short new one are refused with their reason, and the dialog stays open on a refusal.
const changePassword = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: { changePassword: (input: unknown) => changePassword(input) },
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		account: {
			hasPassword: {
				queryOptions: () => ({ queryKey: ['hasPassword'], queryFn: async () => true }),
			},
			setPassword: { mutationOptions: (o: object) => ({ ...o, mutationFn: async () => {} }) },
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { PasswordRow } = await import('./profile-password')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => changePassword.mockReset())

const TOO_SHORT = 'Le mot de passe doit contenir au moins 8 caractères.'

async function openAndFill(current: string, next: string) {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>
				<PasswordRow />
			</I18nextProvider>
		</QueryClientProvider>,
	)
	fireEvent.click(await screen.findByRole('button', { name: 'Changer…' }))
	fireEvent.change(screen.getByLabelText('Mot de passe actuel'), { target: { value: current } })
	fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), { target: { value: next } })
	fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
}

describe('PasswordRow, change', () => {
	it('saves the new password and closes the dialog', async () => {
		changePassword.mockResolvedValue({ data: { token: null }, error: null })
		await openAndFill('old-password', 'new-password-1')

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
		expect(changePassword).toHaveBeenCalledWith({
			currentPassword: 'old-password',
			newPassword: 'new-password-1',
		})
		expect(await screen.findByText('Enregistré')).toBeTruthy()
	})

	it('says the current password is wrong and keeps the dialog open', async () => {
		changePassword.mockResolvedValue({
			data: null,
			error: { status: 400, code: 'INVALID_PASSWORD', message: 'Invalid password' },
		})
		await openAndFill('wrong-password', 'new-password-1')

		expect((await screen.findByRole('alert')).textContent).toBe(
			'Le mot de passe actuel est incorrect.',
		)
		expect(screen.getByRole('dialog')).toBeTruthy()
	})

	it('refuses a new password under 8 characters without calling the server', async () => {
		await openAndFill('old-password', 'short')

		expect(await screen.findByText(TOO_SHORT)).toBeTruthy()
		expect(changePassword).not.toHaveBeenCalled()
		expect(screen.getByRole('dialog')).toBeTruthy()
	})

	it('explains a too short password refused by the server', async () => {
		changePassword.mockResolvedValue({
			data: null,
			error: { status: 400, code: 'PASSWORD_TOO_SHORT', message: 'Password too short' },
		})
		await openAndFill('old-password', 'new-password-1')

		expect((await screen.findByRole('alert')).textContent).toBe(TOO_SHORT)
	})
})
