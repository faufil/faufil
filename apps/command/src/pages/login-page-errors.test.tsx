import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Better Auth's English `error.message` used to pass before the translation:
// « Invalid email or password » in a French app.
vi.mock('@tanstack/react-router', () => ({
	useNavigate: () => vi.fn(),
	getRouteApi: () => ({ useSearch: () => ({}) }),
}))

const signInEmailMock = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: { signIn: { email: (...args: unknown[]) => signInEmailMock(...args) } },
}))

const { I18nextProvider } = await import('react-i18next')
const { LoginPage } = await import('./login-page')

afterEach(() => signInEmailMock.mockReset())

async function signIn(lang: 'fr' | 'en') {
	const i18n = createI18nInstance(lang)
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
	render(
		<I18nextProvider i18n={i18n}>
			<LoginPage />
		</I18nextProvider>,
	)
	const user = userEvent.setup()
	await user.type(
		screen.getByRole('textbox', { name: i18n.t('auth.email') }),
		'someone@example.org',
	)
	await user.type(
		screen.getByLabelText(i18n.t('auth.password'), { selector: 'input' }),
		'wrong-password',
	)
	await user.click(screen.getByRole('button', { name: i18n.t('auth.submit') }))
	return i18n
}

const WRONG_PASSWORD = {
	data: null,
	error: {
		code: 'INVALID_EMAIL_OR_PASSWORD',
		message: 'Invalid email or password',
		status: 401,
		statusText: 'Unauthorized',
	},
}

describe('LoginPage, a refused sign-in in the language of the app', () => {
	it('says a wrong password in French', async () => {
		signInEmailMock.mockResolvedValue(WRONG_PASSWORD)
		await signIn('fr')
		expect(await screen.findByText('Email ou mot de passe incorrect')).toBeTruthy()
		expect(screen.queryByText('Invalid email or password')).toBeNull()
	})

	it('says a wrong password in English', async () => {
		signInEmailMock.mockResolvedValue(WRONG_PASSWORD)
		await signIn('en')
		expect(await screen.findByText('Incorrect email or password')).toBeTruthy()
	})

	it('says too many attempts, from the bare 429 of the rate limiter', async () => {
		signInEmailMock.mockResolvedValue({
			data: null,
			error: {
				message: 'Too many requests. Please try again later.',
				status: 429,
				statusText: 'Too Many Requests',
			},
		})
		const i18n = await signIn('fr')
		expect(await screen.findByText(i18n.t('auth.tooManyAttempts'))).toBeTruthy()
	})

	it('says the server did not answer when the request never completed', async () => {
		signInEmailMock.mockRejectedValue(new TypeError('Failed to fetch'))
		const i18n = await signIn('fr')
		expect(await screen.findByText(i18n.t('auth.serverNoAnswer'))).toBeTruthy()
	})
})
