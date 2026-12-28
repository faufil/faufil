import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// The authorization server sends a signed-out person to /login with an
// Application's signed request. Sign-in and the code both carry it back, and the auth
// client then follows the address the server answers with: the page does not navigate.
const navigateMock = vi.fn()
vi.mock('@tanstack/react-router', () => ({
	useNavigate: () => navigateMock,
	getRouteApi: () => ({ useSearch: () => ({}) }),
}))

const signInMock = vi.fn()
const verifyTotpMock = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: {
		signIn: {
			email: (...args: unknown[]) => signInMock(...args),
		},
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
	navigateMock.mockClear()
	signInMock.mockReset()
	verifyTotpMock.mockReset()
})

const SIGNED =
	'response_type=code&client_id=faufil-qgis&scope=layers%3Aread&state=s&exp=4102444800&sig=XYZ'

function renderPage(query = SIGNED) {
	window.history.replaceState(null, '', query ? `/login?${query}` : '/login')
	return render(
		<I18nextProvider i18n={i18n}>
			<LoginPage />
		</I18nextProvider>,
	)
}

async function signIn() {
	const user = userEvent.setup()
	await user.type(screen.getByLabelText('Email'), 'ada@example.test')
	await user.type(screen.getByLabelText('Mot de passe', { selector: 'input' }), 'secret')
	await user.click(screen.getByRole('button', { name: 'Se connecter' }))
	return user
}

// First: the module keeps the request a page load was opened with.
describe('LoginPage outside any request', () => {
	it('opens the app after a plain sign-in, whose answer says `redirect: false`', async () => {
		signInMock.mockResolvedValue({ data: { redirect: false, token: 't' }, error: null })
		renderPage('')
		await signIn()

		expect(signInMock).toHaveBeenCalledWith({ email: 'ada@example.test', password: 'secret' })
		expect(navigateMock).toHaveBeenCalledWith({ href: '/' })
		expect(screen.getByRole('tab', { name: 'Lien magique' })).toBeTruthy()
	})
})

describe("LoginPage within an Application's request", () => {
	it('signs in with the signed request and leaves the redirect to the auth client', async () => {
		signInMock.mockResolvedValue({ data: { redirect: true, url: '/oauth/consent?x' }, error: null })
		renderPage()
		await signIn()

		expect(signInMock).toHaveBeenCalledWith({
			email: 'ada@example.test',
			password: 'secret',
			oauth_query: SIGNED,
		})
		expect(navigateMock).not.toHaveBeenCalled()
	})

	it('sends the request with the code too, the address having lost it', async () => {
		signInMock.mockResolvedValue({ data: { twoFactorRedirect: true }, error: null })
		verifyTotpMock.mockResolvedValue({
			data: { redirect: true, url: '/oauth/consent?x' },
			error: null,
		})
		renderPage()
		const user = await signIn()
		window.history.replaceState(null, '', '/login')

		await user.type(screen.getByLabelText('Code de vérification'), '123456')
		await user.click(screen.getByRole('button', { name: 'Vérifier' }))
		expect(verifyTotpMock).toHaveBeenCalledWith({ code: '123456', oauth_query: SIGNED })
		expect(navigateMock).not.toHaveBeenCalled()
	})

	it('offers no magic link, which would lose the request', () => {
		renderPage()
		expect(screen.queryByRole('tab', { name: 'Lien magique' })).toBeNull()
	})

	it('signs in without an expired request, which the server would refuse', async () => {
		signInMock.mockResolvedValue({ data: { redirect: false, token: 't' }, error: null })
		renderPage(SIGNED.replace('exp=4102444800', 'exp=100'))
		await signIn()

		expect(signInMock).toHaveBeenCalledWith({ email: 'ada@example.test', password: 'secret' })
		expect(navigateMock).toHaveBeenCalledWith({ href: '/' })
	})
})
