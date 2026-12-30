import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The Opérations page of a trial Organization: a welcome before the first
// Operation, the usual list while one is not closed, what comes next once all are.
const operation = (status: string) => ({
	id: `op-${status}`,
	name: `Opération ${status}`,
	status,
	type: 'REAL',
	owningOrganizationId: 'org-1',
	createdAt: '2026-12-23T08:00:00.000Z',
	updatedAt: '2026-12-23T08:00:00.000Z',
	activatedAt: '2026-12-23T08:00:00.000Z',
	closedAt: status === 'CLOSED' ? '2026-12-24T14:33:00.000Z' : null,
	plannedEndAt: null,
	assetCount: 3,
	memberCount: 8,
})
let operations: ReturnType<typeof operation>[]

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string }) =>
		options.key === 'listMine'
			? { data: [], isPending: false, isError: false }
			: { data: options.key === 'operations' ? operations : undefined, isLoading: false },
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => {
	const queries = (key: string) => ({ queryOptions: () => ({ key }), queryKey: () => [key] })
	return {
		useTRPC: () => ({
			operation: { list: queries('operations') },
			operationMember: {
				listMine: queries('listMine'),
				list: queries('members'),
				selfPromote: { mutationOptions: (options: unknown) => options },
			},
		}),
	}
})
vi.mock('@tanstack/react-router', () => ({
	Link: ({ children }: { children: unknown }) => children,
	useNavigate: () => vi.fn(),
}))
vi.mock('./create-operation-dialog', () => ({
	CreateOperationDialog: ({ triggerLabel }: { triggerLabel?: string }) => (
		<button type="button">{triggerLabel ?? 'Créer une opération'}</button>
	),
}))
vi.mock('@/lib/auth-client', () => ({
	authClient: { useSession: () => ({ data: { user: { name: 'Jeanne Martin' } } }) },
}))
vi.mock('@/components/feedback-button', () => ({
	FeedbackButton: () => <button type="button">Envoyer un retour</button>,
}))

const { I18nextProvider } = await import('react-i18next')
const { OperationsPanel } = await import('./operations-panel')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	operations = []
})

function renderPanel({ canManage = true, trial = true } = {}) {
	render(
		<I18nextProvider i18n={i18n}>
			<OperationsPanel
				organizationId="org-1"
				canManage={canManage}
				trial={trial}
				trialDeletionAt="2027-06-22T14:33:00.000Z"
			/>
		</I18nextProvider>,
	)
}

const createButtons = () => screen.queryAllByRole('button', { name: /^Créer/ })

describe('trial Opérations page, no Operation yet', () => {
	it('welcomes by first name with the three steps and the create button', () => {
		renderPanel()
		expect(screen.getByRole('heading', { name: 'Bienvenue, Jeanne' })).toBeTruthy()
		const steps = screen.getAllByRole('listitem')
		expect(steps).toHaveLength(3)
		expect(within(steps[0]).getByRole('button', { name: 'Créer une opération' })).toBeTruthy()
		expect(within(steps[1]).getByText('Après l’étape 1')).toBeTruthy()
		expect(within(steps[2]).getByText('Après l’étape 2')).toBeTruthy()
		expect(createButtons()).toHaveLength(1)
		const link = screen.getByRole('link', { name: 'Comment se passe l’essai' })
		expect(link.getAttribute('href')).toContain('docs.faufil.org/apres/cloture-et-donnees#')
		expect(screen.queryByText(/25 participants|50 Mo/)).toBeNull()
	})

	it('shows a Member without create right the steps, no button', () => {
		renderPanel({ canManage: false })
		expect(screen.getByText('Créer une Opération')).toBeTruthy()
		expect(createButtons()).toHaveLength(0)
	})
})

describe('trial Opérations page, an Operation not closed', () => {
	it('keeps the usual list, without welcome nor next steps', () => {
		operations = [operation('CLOSED'), operation('PREPARING')]
		renderPanel()
		expect(screen.queryByText(/Bienvenue/)).toBeNull()
		expect(screen.queryByText('Aller plus loin que l’essai')).toBeNull()
		expect(screen.getByText('Opération PREPARING')).toBeTruthy()
	})
})

describe('trial Opérations page, every Operation closed', () => {
	it('opens on the closed list, gives the deletion date and the ways to go on', () => {
		operations = [operation('CLOSED')]
		renderPanel()
		expect(
			screen.getByText('Aucune Opération ouverte. Vous pouvez en créer une nouvelle.'),
		).toBeTruthy()
		expect(screen.getByText('Opération CLOSED')).toBeTruthy()
		expect(
			screen.getByText(
				'Sans nouvelle Opération, vos données restent lisibles jusqu’au 22 juin 2027, puis elles sont supprimées.',
			),
		).toBeTruthy()
		expect(screen.getByRole('link', { name: 'Nous écrire' }).getAttribute('href')).toBe(
			'mailto:hello@faufil.org?subject=Continuer%20avec%20Faufil',
		)
		expect(screen.getByRole('link', { name: 'Devenir partenaire' }).getAttribute('href')).toBe(
			'mailto:hello@faufil.org?subject=Devenir%20partenaire%20de%20Faufil',
		)
		expect(screen.getByRole('button', { name: 'Envoyer un retour' })).toBeTruthy()
		const guide = screen.getByRole('link', { name: 'Lire le guide' })
		expect(guide.getAttribute('href')).toBe('https://docs.faufil.org/auto-hebergement')
		expect(createButtons()).toHaveLength(1)
	})

	it('shows a Member without create right the texts, no create button', () => {
		operations = [operation('CLOSED')]
		renderPanel({ canManage: false })
		expect(screen.getByText('Aller plus loin que l’essai')).toBeTruthy()
		expect(createButtons()).toHaveLength(0)
	})
})

describe('Opérations page outside the trial', () => {
	it('shows none of the trial blocks, with or without Operations', () => {
		renderPanel({ trial: false })
		expect(screen.queryByText(/Bienvenue/)).toBeNull()
		operations = [operation('CLOSED')]
		renderPanel({ trial: false })
		expect(screen.queryByText('Aller plus loin que l’essai')).toBeNull()
		expect(screen.queryByText(/restent lisibles/)).toBeNull()
		expect(
			screen.queryByText('Aucune Opération ouverte. Vous pouvez en créer une nouvelle.'),
		).toBeNull()
	})
})
