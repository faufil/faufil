import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// The Personnes table on a phone: a row per person, the role beside the name,
// the sessions and the removal in ⋯.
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

vi.mock('@/lib/use-compact-layout', () => ({ useCompactLayout: () => true }))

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
const { MembersTable } = await import('./members-table')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderTable(isAdmin: boolean) {
	render(
		<I18nextProvider i18n={i18n}>
			<MembersTable
				members={members as never}
				organizationId="org-1"
				currentUserId="u1"
				isAdmin={isAdmin}
			/>
		</I18nextProvider>,
	)
}
const rowOf = (name: string) => screen.getByText(name).closest('li') as HTMLElement
// Radix opens its menu on pointerdown, not on click.
const openMenu = (name: string) =>
	fireEvent.pointerDown(within(rowOf(name)).getByRole('button', { name: `Actions pour ${name}` }), {
		button: 0,
		ctrlKey: false,
	})

describe('MembersTable on a phone', () => {
	it('draws rows instead of a table, Admins first', () => {
		renderTable(true)
		expect(screen.queryByRole('table')).toBeNull()
		expect(screen.getByText('Ada').closest('li')).toBeTruthy()
		expect(within(rowOf('Ada')).getByText('2 opérations')).toBeTruthy()
		expect(within(rowOf('Étienne Vidal')).getByRole('combobox')).toBeTruthy()
	})

	it('puts the sessions and the removal in ⋯', () => {
		renderTable(true)
		openMenu('Étienne Vidal')
		expect(screen.getByRole('menuitem', { name: 'Voir les sessions' })).toBeTruthy()
		expect(screen.getByRole('menuitem', { name: 'Retirer' })).toBeTruthy()
	})

	it('offers no removal of oneself', () => {
		renderTable(true)
		openMenu('Ada')
		expect(screen.getByRole('menuitem', { name: 'Voir les sessions' })).toBeTruthy()
		expect(screen.queryByRole('menuitem', { name: 'Retirer' })).toBeNull()
	})

	it('leaves ⋯ and the role disabled for a non-Admin', () => {
		renderTable(false)
		const row = rowOf('Étienne Vidal')
		expect(within(row).getByRole('button', { name: 'Actions pour Étienne Vidal' })).toHaveProperty(
			'disabled',
			true,
		)
		expect(within(row).getByRole('combobox')).toHaveProperty('disabled', true)
	})
})
