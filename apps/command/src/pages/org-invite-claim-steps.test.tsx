import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { OrgInviteError } from '@/lib/org-invite-api'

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

const i18n = { fr: createI18nInstance('fr'), en: createI18nInstance('en') }

beforeAll(async () => {
	URL.createObjectURL = () => 'blob:logo'
	URL.revokeObjectURL = () => {}
	for (const instance of Object.values(i18n)) {
		if (!instance.isInitialized) {
			await new Promise<void>((resolve) => instance.on('initialized', () => resolve()))
		}
	}
})

afterEach(() => {
	for (const mock of [navigateMock, signInMock, acceptMock, updateMock, uploadMock, toastMock]) {
		mock.mockReset()
	}
})

function renderForm(isTrial: boolean, language: 'fr' | 'en' = 'fr') {
	return render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n[language]}>
				<ClaimForm inviteId="invite-1" email="jeanne@example.org" isTrial={isTrial} />
			</I18nextProvider>
		</QueryClientProvider>,
	)
}

const button = (name: string) => screen.getByRole('button', { name })
const heading = (name: string) => screen.getByRole('heading', { level: 1, name })

async function fillStep1(user: ReturnType<typeof userEvent.setup>) {
	await user.type(screen.getByLabelText('Nom de votre organisation'), 'Association du Val')
	await user.type(screen.getByLabelText('Votre nom'), 'Jeanne Martin')
	await user.type(screen.getByLabelText('Mot de passe, 8 caractères au moins'), 'motdepasse')
}

describe('ClaimForm, two steps', () => {
	it('creates with « Général » when step 2 is left alone, in the language of the interface', async () => {
		acceptMock.mockResolvedValue({ organizationId: 'org-1' })
		signInMock.mockResolvedValue({ error: null })
		const user = userEvent.setup()
		renderForm(true)
		await fillStep1(user)
		await user.click(
			screen.getByLabelText(
				"Je préviens les personnes que je vais suivre, et j'ai leur accord pour cet essai.",
			),
		)
		await user.click(button('Continuer'))

		expect(document.activeElement).toBe(heading('Votre activité'))
		expect(screen.getByText('Étape 2 sur 2')).toBeTruthy()
		expect(acceptMock).not.toHaveBeenCalled()
		await user.click(button("Créer l'Organisation"))

		expect(acceptMock).toHaveBeenCalledWith('invite-1', {
			organizationName: 'Association du Val',
			adminName: 'Jeanne Martin',
			password: 'motdepasse',
			trialConsent: true,
			activity: 'general',
			locale: 'fr',
		})
		expect(uploadMock).not.toHaveBeenCalled()
		expect(navigateMock).toHaveBeenCalledWith({ to: '/' })
	})

	it('keeps what was typed and the chosen Activity across « Retour »', async () => {
		const user = userEvent.setup()
		renderForm(false)
		await fillStep1(user)
		await user.click(button('Continuer'))
		await user.click(screen.getByRole('radio', { name: 'Feux de forêt' }))
		// Tab leaves the group for the first button.
		await user.tab()
		expect(document.activeElement).toBe(button('Retour'))
		await user.click(button('Retour'))

		expect(document.activeElement).toBe(heading('Créer votre compte'))
		expect(screen.getByText('Étape 1 sur 2')).toBeTruthy()
		expect((screen.getByLabelText('Votre nom') as HTMLInputElement).value).toBe('Jeanne Martin')
		await user.click(button('Continuer'))
		expect((screen.getByRole('radio', { name: 'Feux de forêt' }) as HTMLInputElement).checked).toBe(
			true,
		)
	})

	it('goes back to the address, on the field, when an account already uses it', async () => {
		acceptMock.mockRejectedValue(new OrgInviteError('EMAIL_TAKEN'))
		const user = userEvent.setup()
		renderForm(false)
		await fillStep1(user)
		await user.click(button('Continuer'))
		await user.click(screen.getByRole('radio', { name: 'Secours en montagne' }))
		await user.click(button("Créer l'Organisation"))

		const email = await screen.findByLabelText('E-mail')
		expect(document.activeElement).toBe(email)
		expect(email.getAttribute('aria-invalid')).toBe('true')
		expect(document.getElementById(email.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
			'Un compte existe déjà pour cette adresse.',
		)
		await user.click(button('Continuer'))
		expect(
			(screen.getByRole('radio', { name: 'Secours en montagne' }) as HTMLInputElement).checked,
		).toBe(true)
	})

	it('stays on step 2 for any other refusal', async () => {
		acceptMock.mockRejectedValue(new OrgInviteError('PROVISION_FAILED'))
		const user = userEvent.setup()
		renderForm(false)
		await fillStep1(user)
		await user.click(button('Continuer'))
		await user.click(button("Créer l'Organisation"))

		expect((await screen.findByRole('alert')).textContent).toBe('La création a échoué. Réessayez.')
		expect(heading('Votre activité')).toBeTruthy()
	})

	it('writes the Type names in English from an English interface', async () => {
		acceptMock.mockResolvedValue({ organizationId: 'org-1' })
		signInMock.mockResolvedValue({ error: null })
		const user = userEvent.setup()
		renderForm(false, 'en')
		await user.type(screen.getByLabelText("Your organization's name"), 'Val Rescue')
		await user.type(screen.getByLabelText('Your name'), 'Jane Martin')
		await user.type(screen.getByLabelText(/^Password/), 'longpassword')
		await user.click(button('Continue'))
		await user.click(screen.getByRole('radio', { name: 'Mountain rescue' }))
		await user.click(button('Create the Organization'))

		expect(acceptMock).toHaveBeenCalledWith(
			'invite-1',
			expect.objectContaining({ activity: 'mountain-rescue', locale: 'en' }),
		)
	})

	it('opens the app and says where to add the logo when its upload fails', async () => {
		acceptMock.mockResolvedValue({ organizationId: 'org-1' })
		signInMock.mockResolvedValue({ error: null })
		uploadMock.mockRejectedValue(new Error('FILE_TOO_LARGE'))
		const user = userEvent.setup()
		renderForm(false)
		await fillStep1(user)
		await user.upload(
			screen.getByLabelText('Logo de votre organisation (facultatif)'),
			new File(['x'], 'logo.png', { type: 'image/png' }),
		)
		await user.click(button('Continuer'))
		await user.click(button("Créer l'Organisation"))

		expect(updateMock).not.toHaveBeenCalled()
		expect(toastMock).toHaveBeenCalledWith(
			"Votre compte est créé, mais le logo n'a pas été envoyé. Ajoutez-le dans Identité.",
		)
		expect(navigateMock).toHaveBeenCalledWith({ to: '/' })
	})
})
