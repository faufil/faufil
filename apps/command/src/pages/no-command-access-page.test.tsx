import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const navigateMock = vi.fn()
vi.mock('@tanstack/react-router', () => ({
	useNavigate: () => navigateMock,
}))

const signOutMock = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: { signOut: (...args: unknown[]) => signOutMock(...args) },
}))

// Deferred to after the mocks above, same ordering constraint the mocked
// modules impose everywhere else in this codebase.
const { I18nextProvider } = await import('react-i18next')
const { NoCommandAccessPage } = await import('./no-command-access-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(async () => {
	await i18n.changeLanguage('fr')
	navigateMock.mockClear()
	signOutMock.mockClear()
})

function renderPage() {
	return render(
		<I18nextProvider i18n={i18n}>
			<NoCommandAccessPage />
		</I18nextProvider>,
	)
}

describe('NoCommandAccessPage', () => {
	it('renders the French copy and install link by default', async () => {
		renderPage()

		expect(await screen.findByText("Faufil, c'est sur votre téléphone")).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Installer Faufil Terrain' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Se déconnecter' })).toBeTruthy()
	})

	it('switches to English via the language switcher without a reload', async () => {
		renderPage()
		expect(await screen.findByText("Faufil, c'est sur votre téléphone")).toBeTruthy()

		await i18n.changeLanguage('en')

		expect(await screen.findByText('Faufil is on your phone')).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Install Faufil Terrain' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy()
	})

	it('signs out and navigates to /login on sign-out', async () => {
		const user = userEvent.setup()
		renderPage()

		await user.click(await screen.findByRole('button', { name: 'Se déconnecter' }))

		expect(signOutMock).toHaveBeenCalledTimes(1)
		expect(navigateMock).toHaveBeenCalledWith({ to: '/login' })
	})
})
