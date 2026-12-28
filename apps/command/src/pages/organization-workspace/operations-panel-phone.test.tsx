import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The Organization's Operations on a phone: the three statuses one under the
// other, a card per Operation, the same links and actions as the desktop table.
const operation = (id: string, name: string) => ({
	id,
	name,
	status: 'ACTIVE',
	type: 'REAL',
	owningOrganizationId: 'org-1',
	createdAt: '2026-12-23T08:00:00.000Z',
	updatedAt: '2026-12-23T08:00:00.000Z',
	activatedAt: '2026-12-23T08:00:00.000Z',
	closedAt: null,
	plannedEndAt: null,
	assetCount: 3,
	memberCount: 4,
})
const operations = [
	operation('op-mine', 'Crue de la Loire'),
	operation('op-other', 'Feu de forêt'),
	{ ...operation('op-ready', 'Exercice du lundi'), status: 'PREPARING' },
]

type ListMine = {
	data?: { operation: { id: string }; role: string }[]
	isPending: boolean
	isError: boolean
}
let listMine: ListMine
const navigate = vi.fn()
const selfPromote = vi.fn()

vi.mock('@/lib/use-compact-layout', () => ({ useCompactLayout: () => true }))

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string }) =>
		options.key === 'listMine'
			? listMine
			: { data: options.key === 'operations' ? operations : undefined, isLoading: false },
	useMutation: (options: { onSuccess?: () => void }) => ({
		mutate: (variables: unknown) => {
			selfPromote(variables)
			options.onSuccess?.()
		},
		isPending: false,
	}),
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
	Link: ({
		children,
		to,
		params,
		...rest
	}: { children: ReactNode; to: string; params: { operationId: string } }) => (
		<a href={to.replace('$operationId', params.operationId)} {...rest}>
			{children}
		</a>
	),
	useNavigate: () => navigate,
}))
const createDialogProps = vi.fn()
vi.mock('./create-operation-dialog', () => ({
	CreateOperationDialog: (props: unknown) => {
		createDialogProps(props)
		return null
	},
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
	createDialogProps.mockReset()
	navigate.mockReset()
	selfPromote.mockReset()
	listMine = {
		data: [{ operation: { id: 'op-mine' }, role: 'MEMBER' }],
		isPending: false,
		isError: false,
	}
})

function renderPanel(canManage: boolean, trial = false) {
	render(
		<I18nextProvider i18n={i18n}>
			<OperationsPanel organizationId="org-1" canManage={canManage} trial={trial} />
		</I18nextProvider>,
	)
}

const card = (name: string) => screen.getByText(name).closest('li') as HTMLElement

describe('OperationsPanel on a phone', () => {
	it('lists the statuses one under the other, without tabs', () => {
		renderPanel(false)
		expect(screen.queryByRole('tablist')).toBeNull()
		expect(screen.queryByRole('table')).toBeNull()
		const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
		expect(titles).toEqual(['Ouvertes2', 'En préparation1', 'Clôturées0'])
		const preparing = screen.getByRole('region', { name: 'En préparation1' })
		expect(within(preparing).getByText('Exercice du lundi')).toBeTruthy()
	})

	it('shows the status, the Moyens and the people on each card', () => {
		renderPanel(false)
		expect(card('Crue de la Loire').textContent).toContain('Ouverte·3 moyens·4 personnes')
	})

	it('keeps the link and the gear of an Operation the caller has a role in', () => {
		renderPanel(false)
		const mine = card('Crue de la Loire')
		expect(within(mine).getByRole('link', { name: 'Crue de la Loire' })).toBeTruthy()
		expect(within(mine).getByRole('link', { name: 'Paramètres de Crue de la Loire' })).toBeTruthy()
	})

	it('lets an Organization Admin join an Operation without a role', () => {
		renderPanel(true)
		const other = card('Feu de forêt')
		expect(within(other).queryAllByRole('link')).toHaveLength(0)
		expect(within(other).getByRole('button', { name: 'Rejoindre' })).toBeTruthy()
	})

	it('says so to an Organization Member without a role', () => {
		renderPanel(false)
		expect(within(card('Feu de forêt')).getByText('Vous n’y participez pas')).toBeTruthy()
	})

	it('shortens the create button and drops the summary line', () => {
		renderPanel(true)
		expect(createDialogProps.mock.calls[0]?.[0]).toMatchObject({ triggerLabel: 'Créer' })
		expect(screen.queryByText(/opération ouverte|opérations ouvertes/)).toBeNull()
	})
})
