import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// After a session expired on an Operation page, `returnTo` is that page:
// the login page goes back to it, by password or by password then code.
const navigateMock = vi.fn()
let search: { returnTo?: string } = {}
vi.mock('@tanstack/react-router', () => ({
	useNavigate: () => navigateMock,
	getRouteApi: () => ({ useSearch: () => search }),
}))

const signInEmailMock = vi.fn()
const verifyTotpMock = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: {
		signIn: { email: (...args: unknown[]) => signInEmailMock(...args) },
		twoFactor: { verifyTotp: (...args: unknown[]) => verifyTotpMock(...args) },
	},
}))

const { I18nextProvider } = await import('react-i18next')
const { LoginPage } = await import('./login-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	search = {}
	navigateMock.mockClear()
	signInEmailMock.mockReset()
	verifyTotpMock.mockReset()
})

function renderPage() {
	return render(
		<I18nextProvider i18n={i18n}>
			<LoginPage />
		</I18nextProvider>,
	)
}

async function submitPassword() {
	const user = userEvent.setup()
	await user.type(screen.getByRole('textbox', { name: 'Email' }), 'a@example.org')
	await user.type(screen.getByLabelText('Mot de passe', { selector: 'input' }), 'secret')
	await user.click(screen.getByRole('button', { name: 'Se connecter' }))
}

async function submitCode(code: string) {
	const user = userEvent.setup()
	await user.type(await screen.findByLabelText('Code de vérification'), code)
	await user.click(screen.getByRole('button', { name: 'Vérifier' }))
}

describe('LoginPage, back to the page after a session expired', () => {
	const operationPage = '/operations/op-1?tab=assets#map'

	it('returns to the page, query and hash included, after a password', async () => {
		search = { returnTo: operationPage }
		signInEmailMock.mockResolvedValue({ data: { token: 't' }, error: null })
		renderPage()

		await submitPassword()

		expect(signInEmailMock).toHaveBeenCalled()
		expect(navigateMock).toHaveBeenCalledWith({ href: operationPage })
	})

	it('returns to the page after a password and a code', async () => {
		search = { returnTo: operationPage }
		signInEmailMock.mockResolvedValue({ data: { twoFactorRedirect: true }, error: null })
		verifyTotpMock.mockResolvedValue({ data: { token: 't' }, error: null })
		renderPage()

		await submitPassword()
		await submitCode('123456')

		expect(verifyTotpMock).toHaveBeenCalled()
		expect(navigateMock).toHaveBeenCalledWith({ href: operationPage })
	})

	it.each(['http://localhost/operations/op-1', '//evil.example/', '/\\evil.example/'])(
		'goes to / instead of %j',
		async (returnTo) => {
			search = { returnTo }
			signInEmailMock.mockResolvedValue({ data: { token: 't' }, error: null })
			renderPage()

			await submitPassword()

			expect(navigateMock).toHaveBeenCalledWith({ href: '/' })
		},
	)
})
