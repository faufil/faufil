import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The Organization's Operations as a table: the whole row opens the Operation,
// the date column follows the tab, a sentence replaces the three tiles.
type Fixture = {
	id: string
	name: string
	status?: 'ACTIVE' | 'PREPARING' | 'CLOSED'
	type?: 'REAL' | 'TRAINING'
	assetCount?: number
	plannedEndAt?: string | null
}
const operation = ({ status = 'ACTIVE', type = 'REAL', assetCount = 3, ...rest }: Fixture) => ({
	status,
	type,
	assetCount,
	plannedEndAt: null,
	owningOrganizationId: 'org-1',
	createdAt: '2026-12-20T08:00:00.000Z',
	updatedAt: '2026-12-21T08:00:00.000Z',
	activatedAt: '2026-12-21T08:00:00.000Z',
	closedAt: '2026-12-22T08:00:00.000Z',
	memberCount: 4,
	...rest,
})
let operations: ReturnType<typeof operation>[]
let mine: { operation: { id: string }; role: string }[]

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string }) =>
		options.key === 'listMine'
			? { data: mine, isPending: false, isError: false }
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
	useNavigate: () => vi.fn(),
}))
vi.mock('./create-operation-dialog', () => ({ CreateOperationDialog: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { OperationsPanel } = await import('./operations-panel')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	operations = [operation({ id: 'op-1', name: 'Crue de la Loire' })]
	mine = [{ operation: { id: 'op-1' }, role: 'MEMBER' }]
})

function renderPanel() {
	render(
		<I18nextProvider i18n={i18n}>
			<OperationsPanel organizationId="org-1" canManage />
		</I18nextProvider>,
	)
}

const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
const showTab = (name: RegExp) =>
	fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0, ctrlKey: false })
const columns = () => screen.getAllByRole('columnheader').map((cell) => cell.textContent)

describe('OperationsPanel table', () => {
	it('lays the Operations out in a table with one header per column', () => {
		renderPanel()
		expect(screen.getByRole('table')).toBeTruthy()
		expect(columns()).toEqual([
			'Opération',
			'Type',
			'Depuis le',
			'Moyens',
			'Personnes',
			'Votre rôle',
			'Actions',
		])
	})

	it('gives a row two stops: the name, which opens the Operation, then the gear', () => {
		renderPanel()
		const links = within(row('Crue de la Loire')).getAllByRole('link')
		expect(links.map((link) => link.getAttribute('href'))).toEqual([
			'/operations/op-1',
			'/operations/op-1/parametres',
		])
		expect(links[0]?.textContent).toBe('Crue de la Loire')
		expect(within(row('Crue de la Loire')).queryByRole('button')).toBeNull()
		expect(within(row('Crue de la Loire')).queryByText('Ouvrir')).toBeNull()
	})

	it('keeps the full name of an Operation reachable when it is cut', () => {
		renderPanel()
		const name = within(row('Crue de la Loire')).getByRole('link', { name: 'Crue de la Loire' })
		expect(name.getAttribute('title')).toBe('Crue de la Loire')
	})

	it('shows the type, not the status, and the caller’s role', () => {
		operations = [
			operation({ id: 'op-1', name: 'Crue de la Loire' }),
			operation({ id: 'op-2', name: 'Exercice', type: 'TRAINING' }),
		]
		renderPanel()
		expect(within(row('Crue de la Loire')).getByText('Réelle')).toBeTruthy()
		expect(within(row('Crue de la Loire')).getByText('Membre')).toBeTruthy()
		expect(within(row('Crue de la Loire')).queryByText('Ouverte')).toBeNull()
		expect(within(row('Exercice')).getByText('Entraînement')).toBeTruthy()
		// No role: the cell stays empty and the row says why it does not open.
		expect(within(row('Exercice')).queryByText('Membre')).toBeNull()
		expect(within(row('Exercice')).getByRole('button', { name: 'Rejoindre' })).toBeTruthy()
	})

	it('titles the date column after the tab', () => {
		operations = [
			operation({ id: 'op-1', name: 'Crue de la Loire' }),
			operation({ id: 'op-2', name: 'Préparée', status: 'PREPARING' }),
			operation({ id: 'op-3', name: 'Finie', status: 'CLOSED' }),
		]
		renderPanel()
		expect(within(row('Crue de la Loire')).getByText('21 déc.')).toBeTruthy()
		showTab(/En préparation/)
		expect(columns()).toContain('Créée le')
		expect(within(row('Préparée')).getByText('20 déc.')).toBeTruthy()
		showTab(/Clôturées/)
		expect(columns()).toContain('Clôturée le')
		expect(within(row('Finie')).getByText('22 déc.')).toBeTruthy()
	})

	it('puts the planned end under the date, only when there is one', () => {
		operations = [
			operation({ id: 'op-1', name: 'Crue de la Loire', plannedEndAt: '2030-12-31T12:00:00.000Z' }),
			operation({ id: 'op-2', name: 'Sans fin' }),
		]
		renderPanel()
		expect(within(row('Crue de la Loire')).getByText(/^Fin prévue 31\sdéc\.\s/)).toBeTruthy()
		expect(within(row('Sans fin')).queryByText(/Fin prévue/)).toBeNull()
	})
})

describe('OperationsPanel summary sentence', () => {
	const summary = () => screen.getByText(/opérations? ouvertes?\./).textContent

	it('counts the assets engaged in the open Operations', () => {
		operations = [
			operation({ id: 'op-1', name: 'A', assetCount: 20 }),
			operation({ id: 'op-2', name: 'B' }),
			operation({ id: 'op-3', name: 'C', status: 'PREPARING', assetCount: 9 }),
		]
		renderPanel()
		expect(summary()).toBe('23 moyens engagés dans 2 opérations ouvertes.')
		expect(screen.getByText('23 moyens engagés').tagName).toBe('STRONG')
	})

	it('speaks in the singular for one asset in one Operation', () => {
		operations = [operation({ id: 'op-1', name: 'A', assetCount: 1 })]
		renderPanel()
		expect(summary()).toBe('1 moyen engagé dans 1 opération ouverte.')
	})

	it('says so when no Operation is open', () => {
		operations = [operation({ id: 'op-1', name: 'A', status: 'PREPARING' })]
		renderPanel()
		expect(screen.getByText('Aucune opération ouverte.')).toBeTruthy()
		expect(screen.queryByText(/moyens? engagés?/)).toBeNull()
	})
})
