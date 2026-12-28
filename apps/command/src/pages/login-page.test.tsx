import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// `/login?twoFactor=1`, where the server sends an account with 2FA after a
// magic link.
const navigateMock = vi.fn()
let search: { returnTo?: string; twoFactor?: string } = {}
vi.mock('@tanstack/react-router', () => ({
	useNavigate: () => navigateMock,
	getRouteApi: () => ({ useSearch: () => search }),
}))

const verifyTotpMock = vi.fn()
const verifyBackupCodeMock = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: {
		twoFactor: {
			verifyTotp: (...args: unknown[]) => verifyTotpMock(...args),
			verifyBackupCode: (...args: unknown[]) => verifyBackupCodeMock(...args),
		},
	},
}))

const { I18nextProvider } = await import('react-i18next')
const { LoginPage, loginSearchSchema } = await import('./login-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	search = {}
	navigateMock.mockClear()
	verifyTotpMock.mockReset()
	verifyBackupCodeMock.mockReset()
})

function renderPage() {
	return render(
		<I18nextProvider i18n={i18n}>
			<LoginPage />
		</I18nextProvider>,
	)
}

async function submitCode(code: string) {
	const user = userEvent.setup()
	await user.type(screen.getByLabelText('Code de vérification'), code)
	await user.click(screen.getByRole('button', { name: 'Vérifier' }))
	return user
}

describe('LoginPage, code step after a magic link', () => {
	it('reads `twoFactor=1` from the address, which the router parses as a number', () => {
		expect(loginSearchSchema.parse({ twoFactor: 1 })).toEqual({ twoFactor: '1' })
		expect(loginSearchSchema.parse({})).toEqual({})
	})

	it('shows the sign-in tabs without `twoFactor`', () => {
		renderPage()
		expect(screen.getByRole('tab', { name: 'Mot de passe' })).toBeTruthy()
		expect(screen.queryByLabelText('Code de vérification')).toBeNull()
	})

	it('opens the code step directly, and the right code opens the app', async () => {
		search = { twoFactor: '1', returnTo: '/operations' }
		verifyTotpMock.mockResolvedValue({ data: { token: 't' }, error: null })
		renderPage()
		expect(screen.queryByRole('tab')).toBeNull()

		await submitCode('123456')

		expect(verifyTotpMock).toHaveBeenCalledWith({ code: '123456' })
		expect(navigateMock).toHaveBeenCalledWith({ href: '/operations' })
	})

	it('accepts a backup code too', async () => {
		search = { twoFactor: '1' }
		verifyBackupCodeMock.mockResolvedValue({ data: { token: 't' }, error: null })
		renderPage()
		const user = userEvent.setup()
		await user.click(screen.getByRole('button', { name: 'Utiliser un code de secours' }))

		await submitCode('abcde-fghij')

		expect(verifyBackupCodeMock).toHaveBeenCalledWith({ code: 'abcde-fghij' })
		expect(navigateMock).toHaveBeenCalledWith({ href: '/' })
	})

	it('says an expired request has expired and comes back to sign-in', async () => {
		search = { twoFactor: '1', returnTo: '/operations' }
		verifyTotpMock.mockResolvedValue({
			data: null,
			error: { code: 'INVALID_TWO_FACTOR_COOKIE', status: 401, statusText: 'Unauthorized' },
		})
		renderPage()

		await submitCode('123456')

		expect(await screen.findByText('La demande de code a expiré. Reconnectez-vous.')).toBeTruthy()
		expect(screen.getByRole('tab', { name: 'Mot de passe' })).toBeTruthy()
		expect(navigateMock).toHaveBeenCalledWith({
			to: '/login',
			search: { returnTo: '/operations' },
			replace: true,
		})
	})

	it('keeps the code step on a wrong code', async () => {
		search = { twoFactor: '1' }
		verifyTotpMock.mockResolvedValue({
			data: null,
			error: { code: 'INVALID_CODE', status: 401, statusText: 'Unauthorized' },
		})
		renderPage()

		await submitCode('000000')

		expect(await screen.findByText('Code invalide')).toBeTruthy()
		expect(screen.getByLabelText('Code de vérification')).toBeTruthy()
		expect(navigateMock).not.toHaveBeenCalled()
	})
})
