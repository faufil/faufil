import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// The Agents list (mockup agents-14), « Créer un agent » (agents-15) and
// « Brancher » (agents-16 to agents-18): the key shows once, inside the dialog.
const baseAgents = [
	{
		userId: 'a1',
		name: 'Agent debug',
		createdByName: 'Ada',
		createdAt: new Date('2026-12-01T10:00:00Z'),
		lastUsedAt: null,
		organizations: [
			{ id: 'o1', name: 'Secours du Val', tag: 'SDV', logoUrl: null, role: 'EDITOR' },
		],
		operationCount: 2,
		disabled: false,
	},
	{
		userId: 'a2',
		name: 'Essai QGIS',
		createdByName: null,
		createdAt: new Date('2026-11-01T10:00:00Z'),
		lastUsedAt: null,
		organizations: [],
		operationCount: 0,
		disabled: true,
	},
]
let agents: Record<string, unknown>[] = baseAgents
const organizations = [
	{ id: 'o1', name: 'Secours du Val', myRole: 'ADMIN' },
	{ id: 'o2', name: 'Club de trail', myRole: 'ADMIN' },
	{ id: 'o3', name: 'Autre', myRole: 'MEMBER' },
]

const create = vi.fn()
const add = vi.fn()
const mutations: Record<string, ReturnType<typeof vi.fn>> = { create, add }
// One stable object per mutation, like react-query: the dialogs' effects depend on `reset`.
const results = new Map<string, object>()
function mutationResult(key: string) {
	let result = results.get(key)
	if (!result) {
		result = {
			mutate: vi.fn(),
			mutateAsync: (...args: unknown[]) => (mutations[key] ?? vi.fn())(...args),
			reset: vi.fn(),
			isPending: false,
			isError: false,
		}
		results.set(key, result)
	}
	return result
}

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string }) => ({
		data: options.key === 'organizations' ? organizations : agents,
		isLoading: false,
	}),
	useMutation: (options: { key: string }) => mutationResult(options.key),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@/lib/runtime-config', () => ({ API_URL: 'https://api.example.test/' }))

vi.mock('@tanstack/react-router', () => ({
	Link: ({ children }: { children: unknown }) => children,
}))

const procedure = (key: string) => ({
	queryOptions: () => ({ key }),
	queryKey: () => [key],
	mutationOptions: (o: object = {}) => ({ ...o, key }),
})
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		instanceAgent: {
			list: procedure('agents'),
			get: procedure('agent'),
			create: procedure('create'),
			rotateKey: procedure('rotateKey'),
			disable: procedure('disable'),
			enable: procedure('enable'),
			rename: procedure('rename'),
		},
		organization: { list: procedure('organizations') },
		organizationAgent: { add: procedure('add') },
	}),
}))

const writeText = vi.fn()
Object.assign(navigator, { clipboard: { writeText } })

const { I18nextProvider } = await import('react-i18next')
const { InstanceAgentsPage } = await import('./instance-agents-page')
const { mcpAddress } = await import('./connect-agent-dialog')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

afterEach(() => {
	create.mockReset()
	add.mockReset()
	writeText.mockReset()
	// userEvent.setup() puts its own clipboard in place, behind a getter.
	Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
	agents = baseAgents
})

function renderPage() {
	return render(
		<I18nextProvider i18n={i18n}>
			<InstanceAgentsPage />
		</I18nextProvider>,
	)
}

const created = {
	...baseAgents[0],
	userId: 'a3',
	name: 'Claude',
	organizations: [],
	key: 'fauf_ag_7Kp2abcdefghijklmnopqrstQx9m',
}

async function createThroughDialog() {
	create.mockResolvedValue(created)
	renderPage()
	fireEvent.click(screen.getByRole('button', { name: 'Créer un agent' }))
	const dialog = screen.getByRole('dialog')
	fireEvent.change(within(dialog).getByLabelText('Nom'), { target: { value: ' Claude ' } })
	fireEvent.click(within(dialog).getByLabelText(/Club de trail/))
	fireEvent.change(within(dialog).getByLabelText('Rôle dans Club de trail'), {
		target: { value: 'MEMBER' },
	})
	fireEvent.click(within(dialog).getByRole('button', { name: 'Créer et brancher' }))
	return screen.findByRole('heading', { name: 'Brancher « Claude »' })
}

describe('InstanceAgentsPage', () => {
	it('lists each Agent with its Organization, its Role and its Operations', () => {
		renderPage()
		expect(screen.getByText('Agent debug')).toBeTruthy()
		expect(screen.getByText('Créé par Ada le 1 décembre')).toBeTruthy()
		expect(screen.getByText('Secours du Val')).toBeTruthy()
		expect(screen.getByText('Éditeur')).toBeTruthy()
		expect(screen.getByText('2 Opérations')).toBeTruthy()
		expect(screen.getByText('Actif')).toBeTruthy()
	})

	it('shows a disabled Agent without Organization: « Aucune », « aucun », « Désactivé », « jamais »', () => {
		agents = [baseAgents[1] as Record<string, unknown>]
		renderPage()
		expect(screen.getByText('Créé le 1 novembre')).toBeTruthy()
		expect(screen.getByText('Aucune')).toBeTruthy()
		expect(screen.getAllByText('aucun')).toHaveLength(2)
		expect(screen.getByText('Désactivé')).toBeTruthy()
		expect(screen.getByText('jamais')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Ajouter à une Organisation' })).toBeNull()
	})

	it("says « Selon l'Organisation » for two Roles, each one on keyboard focus", async () => {
		const user = userEvent.setup()
		agents = [
			{
				...baseAgents[0],
				organizations: [
					{ id: 'o1', name: 'Secours du Val', tag: 'SDV', logoUrl: null, role: 'EDITOR' },
					{ id: 'o2', name: 'Club de trail', tag: 'CDT', logoUrl: null, role: 'MEMBER' },
				],
			},
		]
		renderPage()
		expect(screen.getByText('Secours du Val')).toBeTruthy()
		expect(screen.getByText('Club de trail')).toBeTruthy()
		const trigger = screen.getByRole('button', { name: "Selon l'Organisation" })
		trigger.focus()
		await user.keyboard('{Shift>}{Tab}{/Shift}{Tab}')
		const tooltip = await screen.findByRole('tooltip')
		expect(tooltip.textContent).toContain('Secours du Val : Éditeur')
		expect(tooltip.textContent).toContain('Club de trail : Membre')
	})

	it('counts four Organizations, lists them on focus, and writes one Role shared by all', async () => {
		const user = userEvent.setup()
		agents = [
			{
				...baseAgents[0],
				organizations: ['A', 'B', 'C', 'D'].map((letter) => ({
					id: letter,
					name: `Organisation ${letter}`,
					tag: letter,
					logoUrl: null,
					role: 'MEMBER',
				})),
			},
		]
		renderPage()
		expect(screen.getByText('Membre')).toBeTruthy()
		screen.getByRole('button', { name: '4 Organisations' }).focus()
		await user.keyboard('{Shift>}{Tab}{/Shift}{Tab}')
		const tooltip = await screen.findByRole('tooltip')
		for (const letter of ['A', 'B', 'C', 'D']) {
			expect(tooltip.textContent).toContain(`Organisation ${letter}`)
		}
	})

	it('offers to create an Agent from the empty list', () => {
		agents = []
		renderPage()
		expect(screen.getByText('Aucun agent.')).toBeTruthy()
		expect(screen.getAllByRole('button', { name: 'Créer un agent' })).toHaveLength(2)
	})

	it('offers « Ajouter à une Organisation » to an active Agent that has none', () => {
		agents = [{ ...baseAgents[1], disabled: false }]
		renderPage()
		expect(screen.getByText('Aucune')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Ajouter à une Organisation' })).toBeTruthy()
	})

	it('lists only the Organizations the person is Admin of', () => {
		renderPage()
		fireEvent.click(screen.getByRole('button', { name: 'Créer un agent' }))
		const dialog = screen.getByRole('dialog')
		expect(within(dialog).getByText('Club de trail')).toBeTruthy()
		expect(within(dialog).queryByText('Autre')).toBeNull()
	})

	it('creates the Agent, brings it into each ticked Organization, then shows the key once', async () => {
		await createThroughDialog()
		expect(create).toHaveBeenCalledWith({ name: 'Claude' })
		expect(add).toHaveBeenCalledTimes(1)
		expect(add).toHaveBeenCalledWith({ organizationId: 'o2', agentUserId: 'a3', role: 'MEMBER' })

		const dialog = screen.getByRole('dialog')
		expect(within(dialog).getByText('Entré dans Club de trail comme Membre.')).toBeTruthy()
		expect(within(dialog).queryByText(created.key)).toBeNull()
		fireEvent.click(within(dialog).getByRole('button', { name: 'Afficher' }))
		expect(within(dialog).getByText(created.key)).toBeTruthy()

		fireEvent.click(within(dialog).getByRole('button', { name: 'Copier la commande' }))
		await waitFor(() => expect(writeText).toHaveBeenCalled())
		expect(writeText.mock.calls[0]?.[0]).toBe(
			`claude mcp add --transport http faufil \\\n  https://api.example.test/mcp \\\n  --header "Authorization: Bearer ${created.key}"`,
		)
	})

	it('keeps « Terminer » off until the key is said to be copied', async () => {
		await createThroughDialog()
		const done = screen.getByRole('button', { name: 'Terminer' }) as HTMLButtonElement
		expect(done.disabled).toBe(true)
		fireEvent.click(screen.getByLabelText("J'ai copié la clé"))
		expect(done.disabled).toBe(false)
	})

	it('says when an Organization refused the Agent, and still shows the key', async () => {
		add.mockRejectedValue(new Error('FORBIDDEN'))
		await createThroughDialog()
		expect(
			screen.getByText('Pas entré dans Club de trail. Réessayez depuis la fiche.'),
		).toBeTruthy()
		expect(
			screen.getByText("Dans aucune Organisation : il ne voit rien pour l'instant."),
		).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Afficher' })).toBeTruthy()
	})

	it('shows « Branché » once the Agent has made its first call', async () => {
		agents = [...baseAgents, { ...created, lastUsedAt: new Date('2026-12-25T10:00:00Z') }]
		await createThroughDialog()
		expect(await screen.findByText('Branché')).toBeTruthy()
	})

	it('builds the MCP address without a doubled slash', () => {
		expect(mcpAddress('https://api.example.test/')).toBe('https://api.example.test/mcp')
		expect(mcpAddress('')).toBe('/mcp')
	})
})
