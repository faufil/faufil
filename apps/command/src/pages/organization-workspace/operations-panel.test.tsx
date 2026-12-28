import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// A row of the Organization's list of Operations only links to an Operation the
// caller has an Operation Role in; an Organization Admin/Editor without one can join it.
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
const operations = [operation('op-mine', 'Crue de la Loire'), operation('op-other', 'Feu de forêt')]

type ListMine = {
	data?: { operation: { id: string }; role: string }[]
	isPending: boolean
	isError: boolean
}
let listMine: ListMine
const navigate = vi.fn()
const selfPromote = vi.fn()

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

const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
const links = (name: string) => within(row(name)).queryAllByRole('link')

describe('OperationsPanel rows', () => {
	it('keeps the links of an Operation the caller has a role in', () => {
		renderPanel(false)
		const mine = row('Crue de la Loire')
		expect(within(mine).getByRole('link', { name: 'Crue de la Loire' })).toBeTruthy()
		expect(within(mine).getByRole('link', { name: 'Paramètres de Crue de la Loire' })).toBeTruthy()
		expect(within(mine).queryByText('Vous n’y participez pas')).toBeNull()
	})

	it('gives an Organization Member no link to an Operation without a role', () => {
		renderPanel(false)
		expect(links('Feu de forêt')).toHaveLength(0)
		expect(within(row('Feu de forêt')).getByText('Vous n’y participez pas')).toBeTruthy()
		expect(within(row('Feu de forêt')).queryByRole('button', { name: 'Rejoindre' })).toBeNull()
	})

	it('lets an Organization Admin join an Operation without a role, then opens it', () => {
		renderPanel(true)
		expect(links('Feu de forêt')).toHaveLength(0)
		expect(within(row('Feu de forêt')).queryByText('Vous n’y participez pas')).toBeNull()

		fireEvent.click(within(row('Feu de forêt')).getByRole('button', { name: 'Rejoindre' }))
		const dialog = screen.getByRole('dialog', { name: 'Rejoindre Feu de forêt' })
		fireEvent.click(within(dialog).getByRole('button', { name: "S'attribuer ce rôle" }))

		expect(selfPromote).toHaveBeenCalledWith({
			operationId: 'op-other',
			organizationId: 'org-1',
			role: 'EDITOR',
		})
		expect(navigate).toHaveBeenCalledWith({
			to: '/operations/$operationId',
			params: { operationId: 'op-other' },
		})
	})

	it('shows neither link nor "not taking part" while listMine loads', () => {
		listMine = { data: undefined, isPending: true, isError: false }
		renderPanel(true)
		for (const name of ['Crue de la Loire', 'Feu de forêt']) {
			expect(links(name)).toHaveLength(0)
			expect(within(row(name)).queryByText('Vous n’y participez pas')).toBeNull()
			expect(within(row(name)).queryByRole('button', { name: 'Rejoindre' })).toBeNull()
		}
	})

	it('keeps every link when listMine fails', () => {
		listMine = { data: undefined, isPending: false, isError: true }
		renderPanel(false)
		for (const name of ['Crue de la Loire', 'Feu de forêt']) {
			expect(within(row(name)).getByRole('link', { name })).toBeTruthy()
		}
	})
})

// A trial Organization's create buttons know the Operation that blocks a new one.
describe('OperationsPanel at the trial Tier', () => {
	it('hands the open Operation and the caller rights to both create buttons', () => {
		listMine = {
			data: [{ operation: { id: 'op-mine' }, role: 'ADMIN' }],
			isPending: false,
			isError: false,
		}
		renderPanel(true, true)
		expect(createDialogProps).toHaveBeenCalledTimes(2)
		for (const [props] of createDialogProps.mock.calls) {
			expect(props.trialBlocker).toMatchObject({
				operation: { id: 'op-mine' },
				isOperationAdmin: true,
				canOpen: true,
			})
		}
	})

	it('hands no blocker outside the trial', () => {
		renderPanel(true)
		for (const [props] of createDialogProps.mock.calls) expect(props.trialBlocker).toBeNull()
	})
})
