import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// « Créer une organisation » on a self-hosted server: the Organization, then its Activity.
const createMock = vi.fn()
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		organization: {
			create: {
				mutationOptions: (options: object) => ({
					mutationFn: (input: unknown) => createMock(input),
					...options,
				}),
			},
			list: { queryKey: () => ['organization.list'] },
		},
	}),
}))
vi.mock('@/lib/upload', () => ({ uploadImage: vi.fn(), UploadError: class extends Error {} }))

const { I18nextProvider } = await import('react-i18next')
const { CreateOrganizationDialog } = await import('./create-organization-dialog')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
afterEach(() => createMock.mockReset())

function renderDialog() {
	return render(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
		>
			<I18nextProvider i18n={i18n}>
				<CreateOrganizationDialog />
			</I18nextProvider>
		</QueryClientProvider>,
	)
}

const button = (name: string) => screen.getByRole('button', { name })

async function openAndFill(user: ReturnType<typeof userEvent.setup>) {
	await user.click(button('Créer une organisation'))
	await user.type(screen.getByLabelText('Nom'), 'Association du Val')
	await user.type(screen.getByLabelText('Sigle'), 'ADV')
	await user.click(button('Continuer'))
}

describe('CreateOrganizationDialog', () => {
	it('names the Organization in step 2 and sends both steps together', async () => {
		createMock.mockResolvedValue({ id: 'org-1' })
		const user = userEvent.setup()
		renderDialog()
		await openAndFill(user)

		const title = screen.getByRole('heading', { name: 'Activité de « Association du Val »' })
		expect(document.activeElement).toBe(title)
		expect(screen.getByText('Étape 2 sur 2')).toBeTruthy()
		await user.click(screen.getByRole('radio', { name: 'Travaux forestiers' }))
		await user.click(button("Créer l'Organisation"))

		expect(createMock).toHaveBeenCalledWith({
			name: 'Association du Val',
			tag: 'ADV',
			activity: 'forestry',
			locale: 'fr',
		})
		await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
	})

	it('goes back to the tag, on the field, when it is taken', async () => {
		createMock.mockRejectedValue(new Error('TAG_TAKEN'))
		const user = userEvent.setup()
		renderDialog()
		await openAndFill(user)
		await user.click(button("Créer l'Organisation"))

		const tag = await screen.findByLabelText('Sigle')
		expect(document.activeElement).toBe(tag)
		expect(screen.getByText('Ce sigle est déjà pris.')).toBeTruthy()
		expect((screen.getByLabelText('Nom') as HTMLInputElement).value).toBe('Association du Val')
	})

	it('opens on a fresh step 1 after being closed', async () => {
		const user = userEvent.setup()
		renderDialog()
		await openAndFill(user)
		await user.keyboard('{Escape}')
		await user.click(button('Créer une organisation'))

		expect(screen.getByText('Étape 1 sur 2')).toBeTruthy()
		expect((screen.getByLabelText('Nom') as HTMLInputElement).value).toBe('')
	})
})
