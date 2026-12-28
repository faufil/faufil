import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const navigateMock = vi.fn()
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigateMock }))

const signInMock = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: { signIn: { email: (...args: unknown[]) => signInMock(...args) } },
}))

const createMock = vi.fn()
vi.mock('@/lib/trpc', () => ({
	trpcClient: { setup: { createFirstAdmin: { mutate: (input: unknown) => createMock(input) } } },
}))

const { I18nextProvider } = await import('react-i18next')
const { SetupPage, setupTokenFromHash } = await import('./setup-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	navigateMock.mockReset()
	signInMock.mockReset()
	createMock.mockReset()
})

function renderPage() {
	return render(
		<I18nextProvider i18n={i18n}>
			<SetupPage />
		</I18nextProvider>,
	)
}

const submitButton = () => screen.getByRole('button', { name: 'Continuer' })
// Step 1, then step 2 left on « Général ».
async function create(user: ReturnType<typeof userEvent.setup>) {
	await user.click(submitButton())
	await user.click(screen.getByRole('button', { name: "Créer l'Organisation" }))
}

async function fillForm(user: ReturnType<typeof userEvent.setup>, { withToken = true } = {}) {
	if (withToken)
		await user.type(screen.getByLabelText('Jeton de configuration'), 'jeton-du-journal')
	await user.type(screen.getByLabelText('Votre nom'), 'Camille')
	await user.type(screen.getByLabelText('E-mail'), 'camille@example.test')
	await user.type(screen.getByLabelText('Mot de passe'), 'motdepasse-long')
	await user.type(screen.getByLabelText('Nom de votre organisation'), 'Mon asso')
	await user.type(screen.getByLabelText('Identifiant (tag)'), 'ASSO')
}

describe('SetupPage', () => {
	it('flags empty fields without calling the server', async () => {
		const user = userEvent.setup()
		renderPage()

		await user.click(submitButton())

		expect(screen.getByLabelText('Votre nom').getAttribute('aria-invalid')).toBe('true')
		expect(screen.getByLabelText('Identifiant (tag)').getAttribute('aria-invalid')).toBe('true')
		expect(screen.getByText('Adresse email invalide')).toBeTruthy()
		expect(screen.getByText('Le mot de passe doit contenir au moins 8 caractères.')).toBeTruthy()
		expect(createMock).not.toHaveBeenCalled()
	})

	it('creates the account, signs in and goes home', async () => {
		createMock.mockResolvedValue({})
		signInMock.mockResolvedValue({ error: null })
		const user = userEvent.setup()
		renderPage()

		await fillForm(user)
		await create(user)

		expect(createMock).toHaveBeenCalledWith({
			name: 'Camille',
			email: 'camille@example.test',
			password: 'motdepasse-long',
			organizationName: 'Mon asso',
			organizationTag: 'ASSO',
			setupToken: 'jeton-du-journal',
			activity: 'general',
			locale: 'fr',
		})
		expect(signInMock).toHaveBeenCalledWith({
			email: 'camille@example.test',
			password: 'motdepasse-long',
		})
		expect(navigateMock).toHaveBeenCalledWith({ to: '/' })
	})

	it('flags a malformed email and a short password', async () => {
		const user = userEvent.setup()
		renderPage()

		await user.type(screen.getByLabelText('E-mail'), 'camille@')
		await user.type(screen.getByLabelText('Mot de passe'), '1234567')
		await user.click(submitButton())

		expect(screen.getByLabelText('E-mail').getAttribute('aria-invalid')).toBe('true')
		expect(screen.getByLabelText('Mot de passe').getAttribute('aria-invalid')).toBe('true')
		expect(createMock).not.toHaveBeenCalled()
	})

	it.each([
		['returns an error', () => signInMock.mockResolvedValue({ error: { message: 'no' } })],
		['throws', () => signInMock.mockRejectedValue(new Error('offline'))],
	])('goes to /login when the sign-in %s after creation', async (_, arrange) => {
		createMock.mockResolvedValue({})
		arrange()
		const user = userEvent.setup()
		renderPage()

		await fillForm(user)
		await create(user)

		expect(navigateMock).toHaveBeenCalledWith({ to: '/login' })
	})

	// The link printed by the API at startup fills the token in.
	it('takes the token from the link fragment', async () => {
		window.location.hash = '#token=abc_DEF-123'
		createMock.mockResolvedValue({})
		signInMock.mockResolvedValue({ error: null })
		const user = userEvent.setup()
		renderPage()

		expect((screen.getByLabelText('Jeton de configuration') as HTMLInputElement).value).toBe(
			'abc_DEF-123',
		)
		await fillForm(user, { withToken: false })
		await create(user)

		expect(createMock).toHaveBeenCalledWith(expect.objectContaining({ setupToken: 'abc_DEF-123' }))
		window.location.hash = ''
	})
})

describe('setupTokenFromHash', () => {
	it('reads the token, or nothing', () => {
		expect(setupTokenFromHash('#token=a%2Bb')).toBe('a+b')
		expect(setupTokenFromHash('')).toBe('')
		expect(setupTokenFromHash('#other=1')).toBe('')
	})
})
