import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const navigateMock = vi.fn()
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigateMock }))

const signInMock = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: { signIn: { email: (...args: unknown[]) => signInMock(...args) } },
}))

const acceptMock = vi.fn()
vi.mock('@/lib/org-invite-api', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/lib/org-invite-api')>()),
	acceptOrgInvite: (...args: unknown[]) => acceptMock(...args),
}))

const updateMock = vi.fn()
vi.mock('@/lib/trpc', () => ({
	trpcClient: { organization: { update: { mutate: (input: unknown) => updateMock(input) } } },
}))

const uploadMock = vi.fn()
vi.mock('@/lib/upload', () => ({ uploadImage: (file: File) => uploadMock(file) }))

const toastMock = vi.fn()
vi.mock('sonner', () => ({ toast: (message: string) => toastMock(message) }))

const { I18nextProvider } = await import('react-i18next')
const { ClaimForm } = await import('./org-invite-claim-form')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	// jsdom has no object URLs; the logo preview only needs a string.
	URL.createObjectURL = () => 'blob:logo'
	URL.revokeObjectURL = () => {}
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	for (const mock of [navigateMock, signInMock, acceptMock, updateMock, uploadMock, toastMock]) {
		mock.mockReset()
	}
})

function renderForm(isTrial: boolean) {
	return render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>
				<ClaimForm inviteId="invite-1" email="jeanne@example.org" isTrial={isTrial} />
			</I18nextProvider>
		</QueryClientProvider>,
	)
}

const submit = () => screen.getByRole('button', { name: 'Continuer' })

describe('ClaimForm', () => {
	it('asks for no tag', () => {
		renderForm(false)
		expect(screen.queryByLabelText(/Identifiant/)).toBeNull()
		expect(screen.queryByRole('checkbox')).toBeNull()
	})

	it('shows every error in French, tied to its field, without calling the server', async () => {
		const user = userEvent.setup()
		renderForm(true)
		await user.type(screen.getByLabelText('Mot de passe, 8 caractères au moins'), 'court')
		await user.click(submit())

		const name = screen.getByLabelText('Nom de votre organisation')
		expect(name.getAttribute('aria-invalid')).toBe('true')
		expect(document.getElementById(name.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
			'Saisissez le nom de votre organisation.',
		)
		expect(screen.getByText('Saisissez votre nom.')).toBeTruthy()
		expect(screen.getByText('Le mot de passe doit contenir au moins 8 caractères.')).toBeTruthy()
		expect(screen.getByRole('alert').textContent).toBe('Cochez la case pour continuer.')
		expect(document.activeElement).toBe(name)
		expect(acceptMock).not.toHaveBeenCalled()
	})
})
