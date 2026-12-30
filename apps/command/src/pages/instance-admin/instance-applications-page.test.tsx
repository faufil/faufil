import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// The Instance Manager's Applications page. A return address is checked before
// sending, the secret shows once, disabling asks first. The form and the secret
// live in a dialog.
const baseApplications = [
	{
		clientId: 'faufil-qgis',
		name: 'QGIS',
		kind: 'installed',
		redirectUris: ['http://127.0.0.1/callback'],
		permissions: ['operations:read', 'layers:write'],
		disabled: false,
		builtIn: true,
		createdAt: null,
	},
	{
		clientId: 'c2',
		name: 'Tableau',
		kind: 'web',
		redirectUris: ['https://exemple.org/callback'],
		permissions: ['operations:read'],
		disabled: true,
		builtIn: false,
		createdAt: null,
	},
]

let applications: typeof baseApplications = baseApplications

const writeText = vi.fn(() => Promise.resolve())
Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

type MutationKey = 'declare' | 'setDisabled'
const mutate = { declare: vi.fn(), setDisabled: vi.fn() }
let onDeclareSuccess: ((value: unknown) => void) | undefined
const reset = vi.fn()

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: applications, isLoading: false }),
	useMutation: (options: { key: MutationKey; onSuccess?: (value: unknown) => void }) => {
		if (options.key === 'declare') onDeclareSuccess = options.onSuccess
		return { mutate: mutate[options.key], isPending: false, isError: false, reset }
	},
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		instanceApplication: {
			list: { queryOptions: () => ({}), queryKey: () => ['instanceApplication'] },
			declare: { mutationOptions: (o: object) => ({ ...o, key: 'declare' }) },
			setDisabled: { mutationOptions: (o: object) => ({ ...o, key: 'setDisabled' }) },
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { InstanceApplicationsPage } = await import('./instance-applications-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	for (const fn of Object.values(mutate)) fn.mockReset()
	writeText.mockClear()
	applications = baseApplications
})

function renderPage() {
	return render(
		<I18nextProvider i18n={i18n}>
			<InstanceApplicationsPage />
		</I18nextProvider>,
	)
}

function openMenu(name: string) {
	const trigger = screen.getByRole('button', { name: `Actions pour ${name}` })
	fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' })
}

function fillForm(redirect: string) {
	fireEvent.click(screen.getByRole('button', { name: 'Déclarer une application' }))
	fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Tableau de bord' } })
	fireEvent.click(screen.getByLabelText('Site web'))
	fireEvent.change(screen.getByLabelText('Adresses de retour, une par ligne'), {
		target: { value: redirect },
	})
	fireEvent.click(screen.getByLabelText('Voir les calques'))
}

describe('InstanceApplicationsPage', () => {
	it('writes the type under the name, its permissions and its state', () => {
		renderPage()
		expect(screen.getByText('Logiciel installé')).toBeTruthy()
		expect(screen.getByText('Site web')).toBeTruthy()
		expect(screen.queryByText('faufil-qgis')).toBeNull()
		expect(screen.getByText('Active')).toBeTruthy()
		expect(screen.getByText('Désactivée')).toBeTruthy()
	})

	it('copies the identifier from the menu', () => {
		renderPage()
		openMenu('QGIS')
		fireEvent.click(screen.getByRole('menuitem', { name: "Copier l'identifiant" }))
		expect(writeText).toHaveBeenCalledWith('faufil-qgis')
	})

	it('offers to declare one from the empty list', () => {
		applications = []
		renderPage()
		expect(screen.getByText('Aucune application.')).toBeTruthy()
		expect(screen.getAllByRole('button', { name: 'Déclarer une application' })).toHaveLength(2)
	})

	it('names a refused http:// address and keeps the form from sending', () => {
		renderPage()
		fillForm('http://exemple.org/callback')
		expect(screen.getByText(/Adresse refusée : http:\/\/exemple\.org\/callback/)).toBeTruthy()
		const submit = screen.getByRole('button', { name: 'Déclarer' })
		expect((submit as HTMLButtonElement).disabled).toBe(true)
	})

	it('sends the declaration, then shows the secret once in the dialog', () => {
		renderPage()
		fillForm('https://exemple.org/callback\n\nhttp://localhost:8080/cb')
		fireEvent.click(screen.getByRole('button', { name: 'Déclarer' }))
		expect(mutate.declare).toHaveBeenCalledWith({
			name: 'Tableau de bord',
			kind: 'web',
			redirectUris: ['https://exemple.org/callback', 'http://localhost:8080/cb'],
			permissions: ['layers:read'],
		})

		act(() => {
			onDeclareSuccess?.({ ...applications[1], clientId: 'c3', clientSecret: 'fcs_secret' })
		})
		const dialog = screen.getByRole('dialog')
		expect(within(dialog).getByText('c3')).toBeTruthy()
		expect(within(dialog).queryByText('fcs_secret')).toBeNull()
		fireEvent.click(within(dialog).getByRole('button', { name: 'Afficher' }))
		expect(within(dialog).getByText('fcs_secret')).toBeTruthy()
		const done = within(dialog).getByRole('button', { name: 'Terminer' }) as HTMLButtonElement
		expect(done.disabled).toBe(true)
		fireEvent.click(within(dialog).getByLabelText("J'ai copié le secret"))
		expect(done.disabled).toBe(false)
	})

	it('asks before disabling', () => {
		renderPage()
		openMenu('QGIS')
		fireEvent.click(screen.getByRole('menuitem', { name: 'Désactiver' }))
		expect(mutate.setDisabled).not.toHaveBeenCalled()
		const dialog = screen.getByRole('alertdialog')
		expect(within(dialog).getByText(/refusée dès son prochain appel/)).toBeTruthy()
		fireEvent.click(within(dialog).getByRole('button', { name: 'Désactiver' }))
		expect(mutate.setDisabled).toHaveBeenCalledWith({ clientId: 'faufil-qgis', disabled: true })
	})

	it('enables a disabled Application at once', () => {
		renderPage()
		openMenu('Tableau')
		fireEvent.click(screen.getByRole('menuitem', { name: 'Réactiver' }))
		expect(mutate.setDisabled).toHaveBeenCalledWith({ clientId: 'c2', disabled: false })
	})
})
