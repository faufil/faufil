import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// The Personnes table (design-refs/1602, org-02).
const members = [
	{
		userId: 'u3',
		userName: 'Étienne Vidal',
		userEmail: 'e.vidal@example.test',
		role: 'MEMBER',
		isAgent: false,
		operations: [{ id: 'op-1', name: 'Crue' }],
	},
	{
		userId: 'u2',
		userName: 'Agent debug',
		userEmail: 'a@agent.faufil.invalid',
		role: 'EDITOR',
		isAgent: true,
		agentCreatedByName: 'Claire Roux',
		operations: [],
	},
	{
		userId: 'u1',
		userName: 'Ada',
		userEmail: 'ada@example.test',
		role: 'ADMIN',
		isAgent: false,
		operations: [
			{ id: 'op-1', name: 'Crue' },
			{ id: 'op-2', name: 'Trail' },
		],
	},
]

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: [] }),
	useMutation: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@/lib/trpc', () => {
	const procedure = {
		queryOptions: () => ({}),
		queryKey: () => [],
		mutationOptions: () => ({}),
	}
	return {
		useTRPC: () => ({
			organizationMember: { list: procedure, updateRole: procedure, remove: procedure },
			session: {
				listForOrganizationMember: procedure,
				revokeForOrganizationMember: procedure,
			},
		}),
	}
})

const { I18nextProvider } = await import('react-i18next')
const { MembersTable, sortAndFilterMembers } = await import('./members-table')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderTable(role: 'ADMIN' | 'EDITOR') {
	return render(
		<I18nextProvider i18n={i18n}>
			<MembersTable
				members={members as never}
				organizationId="org-1"
				currentUserId="u1"
				isAdmin={role === 'ADMIN'}
			/>
		</I18nextProvider>,
	)
}

describe('MembersTable', () => {
	it('counts the Operations each person takes part in', () => {
		renderTable('ADMIN')
		expect(screen.getByText('2 opérations')).toBeTruthy()
		expect(screen.getByText('1 opération')).toBeTruthy()
		expect(screen.getByText('Aucune')).toBeTruthy()
	})

	it('finds a person by name, ignoring accents and case', () => {
		renderTable('ADMIN')
		fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher une personne' }), {
			target: { value: 'etienne' },
		})
		expect(screen.getByText('Étienne Vidal')).toBeTruthy()
		expect(screen.queryByText('Ada')).toBeNull()
	})

	it('lets only an Admin change a role or open the sign-ins', () => {
		renderTable('EDITOR')
		for (const select of screen.getAllByRole('combobox', { name: /, changer le rôle de / })) {
			expect((select as HTMLSelectElement).disabled).toBe(true)
		}
		for (const button of screen.getAllByRole('button', { name: 'Voir' })) {
			expect((button as HTMLButtonElement).disabled).toBe(true)
		}
	})
})

// An Agent shows who created it, never its technical address.
describe('MembersTable and Agents', () => {
	it('shows who created an Agent in place of its address', () => {
		renderTable('ADMIN')
		expect(screen.getByText('Créé par Claire Roux, Gestionnaire d’instance')).toBeTruthy()
		expect(screen.queryByText('a@agent.navis.invalid')).toBeNull()
		expect(screen.getAllByTestId('agent-avatar')).toHaveLength(1)
	})

	it('filters people and Agents, each with its count', () => {
		renderTable('ADMIN')
		expect(screen.getByRole('radio', { name: 'Tous 3' })).toBeTruthy()
		fireEvent.click(screen.getByRole('radio', { name: 'Agents 1' }))
		expect(screen.getByText('Agent debug')).toBeTruthy()
		expect(screen.queryByText('Ada')).toBeNull()
		fireEvent.click(screen.getByRole('radio', { name: 'Personnes 2' }))
		expect(screen.queryByText('Agent debug')).toBeNull()
		expect(screen.getByText('Ada')).toBeTruthy()
	})

	it('never finds an Agent by its technical address', () => {
		renderTable('ADMIN')
		fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher une personne' }), {
			target: { value: 'navis' },
		})
		expect(screen.queryByText('Agent debug')).toBeNull()
	})
})

describe('sortAndFilterMembers', () => {
	it('lists Admins, then Editors, then Members', () => {
		const sorted = sortAndFilterMembers(members as never, '')
		expect(sorted.map((m) => m.userId)).toEqual(['u1', 'u2', 'u3'])
	})
})
