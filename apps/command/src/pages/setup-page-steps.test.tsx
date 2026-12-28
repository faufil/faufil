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
const { SetupPage } = await import('./setup-page')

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

// What the server refuses after step 2.
const submitButton = () => screen.getByRole('button', { name: 'Continuer' })
// Step 1, then step 2 left on « Général ».
async function create(user: ReturnType<typeof userEvent.setup>) {
	await user.click(submitButton())
	await user.click(screen.getByRole('button', { name: "Créer l'Organisation" }))
}

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
	await user.type(screen.getByLabelText('Jeton de configuration'), 'jeton-du-journal')
	await user.type(screen.getByLabelText('Votre nom'), 'Camille')
	await user.type(screen.getByLabelText('E-mail'), 'camille@example.test')
	await user.type(screen.getByLabelText('Mot de passe'), 'motdepasse-long')
	await user.type(screen.getByLabelText('Nom de votre organisation'), 'Mon asso')
	await user.type(screen.getByLabelText('Identifiant (tag)'), 'ASSO')
}

describe('SetupPage, refused at step 2', () => {
	it.each([
		['EMAIL_TAKEN', 'E-mail', 'Un compte existe déjà pour cette adresse.'],
		[
			'TAG_TAKEN',
			'Identifiant (tag)',
			'Cet identifiant est déjà utilisé par une autre Organisation. Choisissez-en un autre.',
		],
		['SETUP_TOKEN_INVALID', 'Jeton de configuration', 'Jeton de configuration incorrect.'],
	])('goes back to the field on %s and keeps what was typed', async (code, label, message) => {
		createMock.mockRejectedValue(new Error(code))
		const user = userEvent.setup()
		renderPage()
		await fillForm(user)
		await create(user)

		const field = await screen.findByLabelText(label)
		expect(document.activeElement).toBe(field)
		expect(document.getElementById(field.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
			message,
		)
		expect((screen.getByLabelText('Votre nom') as HTMLInputElement).value).toBe('Camille')
		expect(signInMock).not.toHaveBeenCalled()
	})

	it('stays on the Activity for any other refusal', async () => {
		createMock.mockRejectedValue(new Error('boom'))
		const user = userEvent.setup()
		renderPage()
		await fillForm(user)
		await create(user)

		expect((await screen.findByRole('alert')).textContent).toBe('La création a échoué. Réessayez.')
		expect(screen.getByRole('heading', { level: 1, name: 'Votre activité' })).toBeTruthy()
	})
})
