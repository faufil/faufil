import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The name and the photo say « Enregistré » only once the server has accepted the
// change; a refusal (a 500 here) shows the reason, never « Enregistré ».
const updateUser = vi.fn()
const refetch = vi.fn()
const uploadImage = vi.fn()
vi.mock('@/lib/auth-client', () => ({
	authClient: {
		updateUser: (input: unknown) => updateUser(input),
		useSession: () => ({ refetch }),
	},
}))
vi.mock('@/lib/upload', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/lib/upload')>()),
	uploadImage: (file: File) => uploadImage(file),
}))
vi.mock('@/lib/trpc', () => ({ useTRPC: () => ({}) }))

const { I18nextProvider } = await import('react-i18next')
const { ProfileCard } = await import('./profile-sections')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	updateUser.mockReset()
	refetch.mockReset()
	uploadImage.mockReset()
})

const SERVER_ERROR = { data: null, error: { status: 500, message: 'Internal Server Error' } }
const NOT_SAVED = 'Non enregistré. Vérifiez la connexion, puis réessayez.'

function renderCard(image: string | null = null) {
	return render(
		<I18nextProvider i18n={i18n}>
			<ProfileCard name="Claire Vernet" image={image} />
		</I18nextProvider>,
	)
}

function rename(value: string) {
	const input = screen.getByLabelText('Nom')
	fireEvent.change(input, { target: { value } })
	fireEvent.keyDown(input, { key: 'Enter' })
}

function choosePhoto(container: HTMLElement) {
	const input = container.querySelector('input[type=file]') as HTMLInputElement
	const file = new File(['x'], 'portrait.png', { type: 'image/png' })
	fireEvent.change(input, { target: { files: [file] } })
}

describe('ProfileCard', () => {
	it('says « Enregistré » once the server has saved the name', async () => {
		updateUser.mockResolvedValue({ data: { status: true }, error: null })
		renderCard()
		rename('Claire V.')
		expect(await screen.findByText('Enregistré')).toBeTruthy()
		expect(updateUser).toHaveBeenCalledWith({ name: 'Claire V.' })
	})

	it('shows the error, never « Enregistré », when the server refuses the name', async () => {
		updateUser.mockResolvedValue(SERVER_ERROR)
		renderCard()
		rename('Claire V.')
		expect(await screen.findByText(NOT_SAVED)).toBeTruthy()
		expect(screen.queryByText('Enregistré')).toBeNull()
		expect((screen.getByLabelText('Nom') as HTMLInputElement).value).toBe('Claire V.')
	})

	it('shows the error, never « Enregistré », when the server refuses the photo', async () => {
		uploadImage.mockResolvedValue('/api/uploads/files/a.webp')
		updateUser.mockResolvedValue(SERVER_ERROR)
		const { container } = renderCard()
		choosePhoto(container)
		expect(await screen.findByText(NOT_SAVED)).toBeTruthy()
		expect(screen.queryByText('Enregistré')).toBeNull()
		expect(updateUser).toHaveBeenCalledWith({ image: '/api/uploads/files/a.webp' })
	})

	it('shows the error when the upload itself fails', async () => {
		uploadImage.mockRejectedValue(new Error('500'))
		const { container } = renderCard()
		choosePhoto(container)
		await waitFor(() =>
			expect(screen.getByRole('button', { name: /Changer la photo/ })).toBeTruthy(),
		)
		expect(await screen.findByText(i18n.t('common.uploadError.UNKNOWN'))).toBeTruthy()
		expect(updateUser).not.toHaveBeenCalled()
	})

	it('saves a new photo and says « Enregistré »', async () => {
		uploadImage.mockResolvedValue('/api/uploads/files/a.webp')
		updateUser.mockResolvedValue({ data: { status: true }, error: null })
		const { container } = renderCard()
		choosePhoto(container)
		expect(await screen.findByText('Enregistré')).toBeTruthy()
		expect(refetch).toHaveBeenCalled()
	})
})
