import { createI18nInstance } from '@faufil/i18n'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// The Personnes tab of Participants (design-refs/1602, op-02).
const member = (
	userId: string,
	userName: string,
	role: string,
	organizationId: string | null,
	isPublicLinkService = false,
) => ({
	userId,
	userName,
	userEmail: `${userId}@example.test`,
	role,
	organizationId,
	isPublicLinkService,
	isAgent: false,
})

const members = [
	member('u-obs', 'Nadia Haddad', 'OBSERVER', 'org-val'),
	member('u-elo', 'Élodie Roux', 'MEMBER', 'org-marais'),
	member('u-mal', 'Malik Benali', 'MEMBER', 'org-val'),
	member('u-ada', 'Ada', 'ADMIN', 'org-val'),
	member('u-edi', 'Claire Morel', 'EDITOR', 'org-val'),
	member('u-link', 'Lien public', 'OBSERVER', 'org-val', true),
]

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: [] }),
	useMutation: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@/lib/trpc', () => {
	const procedure = { queryOptions: () => ({}), queryKey: () => [], mutationOptions: () => ({}) }
	return {
		useTRPC: () => ({ operationMember: { list: procedure, updateRole: procedure } }),
	}
})

const { I18nextProvider } = await import('react-i18next')
const { OperationMembersTable, moyenLookup } = await import('./operation-members-table')
const { canManageParticipant, sortAndFilterParticipants } = await import(
	'./operation-members-filter'
)

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const organizationName = (id: string | null) =>
	({ 'org-val': 'Secours du Val', 'org-marais': 'Marais Vivants' })[id ?? ''] ?? null

function renderTable({
	me = 'u-ada',
	assignments = [{ userId: 'u-mal', assetId: 'a-1', assetName: 'Binôme 2' }],
	list = members,
}: {
	me?: string
	assignments?: { userId: string; assetId: string; assetName: string }[]
	list?: typeof members
} = {}) {
	const myMembership = list.find((m) => m.userId === me) ?? null
	return render(
		<I18nextProvider i18n={i18n}>
			<OperationMembersTable
				operationId="op-1"
				members={list as never}
				organizationName={organizationName}
				moyenOf={moyenLookup(assignments, [], [])}
				currentUserId={me}
				myMembership={myMembership as never}
				onRemove={vi.fn()}
			/>
		</I18nextProvider>,
	)
}

const search = (value: string) =>
	fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher une personne' }), {
		target: { value },
	})

const names = () =>
	screen
		.getAllByRole('row')
		.slice(1)
		.map((row) => within(row).getAllByRole('cell')[0]?.textContent ?? '')

describe('OperationMembersTable', () => {
	it('finds « Élodie » from « elodie »', () => {
		renderTable()
		search('elodie')
		expect(names()).toEqual([expect.stringContaining('Élodie Roux')])
	})

	it('finds a person from the name of their Moyen', () => {
		renderTable()
		search('binome 2')
		expect(names()).toEqual([expect.stringContaining('Malik Benali')])
	})

	it('finds a person from their Organisation', () => {
		renderTable()
		search('marais')
		expect(names()).toEqual([expect.stringContaining('Élodie Roux')])
	})

	it('shows the Moyen of the current Assignment, or « Aucun »', () => {
		renderTable()
		const malik = screen.getByText('Malik Benali').closest('tr') as HTMLElement
		expect(within(malik).getByText('Binôme 2')).toBeTruthy()
		const nadia = screen.getByText('Nadia Haddad').closest('tr') as HTMLElement
		expect(within(nadia).getByText('Aucun')).toBeTruthy()
	})

	it('combines the search and the role filter, and the count follows', () => {
		const many = Array.from({ length: 30 }, (_, i) =>
			member(`m-${i}`, `Bénévole ${String(i).padStart(2, '0')}`, 'MEMBER', 'org-val'),
		)
		renderTable({ list: [...members, ...many] })
		expect(screen.getByText(/25 personnes sur 35/)).toBeTruthy()
		fireEvent.change(screen.getByRole('combobox', { name: 'Filtrer par rôle' }), {
			target: { value: 'MEMBER' },
		})
		expect(screen.getByText(/25 personnes sur 32/)).toBeTruthy()
		search('benevole')
		expect(screen.getByText(/25 personnes sur 30/)).toBeTruthy()
		fireEvent.click(screen.getByRole('button', { name: 'Afficher tout' }))
		expect(names()).toHaveLength(30)
		search('personne inconnue')
		expect(screen.getByText('Aucune personne pour « personne inconnue »')).toBeTruthy()
	})

	it('« Effacer la recherche » brings the list back', () => {
		renderTable()
		search('zodiac')
		expect(names()).toEqual([])
		fireEvent.click(screen.getByRole('button', { name: 'Effacer la recherche' }))
		expect(names()).toHaveLength(5)
		expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('')
	})

	it('never lists a public link service account', () => {
		renderTable()
		expect(screen.queryByText('Lien public')).toBeNull()
		expect(names()).toHaveLength(5)
	})

	it('sorts Admin, Editor, Member, Actor, Observer, then by name', () => {
		renderTable()
		const expected = ['Ada', 'Claire Morel', 'Élodie Roux', 'Malik Benali', 'Nadia Haddad']
		expect(names().map((cell) => expected.find((name) => cell.includes(name)))).toEqual(expected)
	})

	it('lets an Editor act only on people of their Organisation, Admins aside', () => {
		renderTable({ me: 'u-edi' })
		const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
		expect(
			within(row('Malik Benali')).getByRole('button', { name: /, rôle de Malik Benali$/ }),
		).toBeTruthy()
		expect(
			within(row('Malik Benali')).getByRole('button', { name: 'Actions pour Malik Benali' }),
		).toBeTruthy()
		for (const name of ['Élodie Roux', 'Ada']) {
			expect(within(row(name)).queryAllByRole('button')).toEqual([])
		}
		expect(within(row('Ada')).getByText('Admin')).toBeTruthy()
	})

	it('shows no action at all to a Member', () => {
		renderTable({ me: 'u-mal' })
		expect(screen.queryByRole('button', { name: /, rôle de / })).toBeNull()
		expect(screen.queryByRole('button', { name: /^Actions pour / })).toBeNull()
	})

	it('shows the Organisation column only on a shared Operation', () => {
		renderTable()
		expect(screen.getByRole('columnheader', { name: 'Organisation' })).toBeTruthy()
		const single = members.map((m) => ({ ...m, organizationId: 'org-val' }))
		cleanup()
		renderTable({ list: single })
		expect(screen.queryByRole('columnheader', { name: 'Organisation' })).toBeNull()
		expect(within(screen.getAllByRole('row')[1] as HTMLElement).getAllByRole('cell')).toHaveLength(
			4,
		)
	})

	it('has a single roles hint, in the Rôle header', () => {
		renderTable()
		expect(screen.getAllByRole('button', { name: 'Les rôles' })).toHaveLength(1)
	})
})

describe('canManageParticipant', () => {
	it('lets an Admin manage anyone, and nobody else without a role', () => {
		const target = { role: 'ADMIN' as const, organizationId: 'org-x' }
		expect(canManageParticipant({ role: 'ADMIN', organizationId: 'org-y' }, target)).toBe(true)
		expect(canManageParticipant(null, target)).toBe(false)
		expect(
			canManageParticipant(
				{ role: 'MEMBER', organizationId: 'org-x' },
				{ role: 'MEMBER', organizationId: 'org-x' },
			),
		).toBe(false)
	})
})

describe('sortAndFilterParticipants', () => {
	it('keeps only the chosen role', () => {
		const result = sortAndFilterParticipants(
			members as never,
			{ query: '', role: 'MEMBER' },
			{ organizationName, moyenOf: () => null },
		)
		expect(result.map((m) => m.userId)).toEqual(['u-elo', 'u-mal'])
	})
})

// An Agent keeps a person's row and role selector, with its Organization Role in place
// of its technical address.
describe('OperationMembersTable and Agents', () => {
	const agent = {
		...member('u-bot', 'Agent debug', 'EDITOR', 'org-val'),
		userEmail: 'agent-bot@agent.navis.invalid',
		isAgent: true,
		agentOrganizationRole: 'EDITOR',
	}

	it('shows its Organization Role, never its address', () => {
		renderTable({ list: [...members, agent] })
		const row = screen.getByText('Agent debug').closest('tr') as HTMLElement
		expect(within(row).getByText('Organisation : Éditeur')).toBeTruthy()
		expect(screen.queryByText('agent-bot@agent.navis.invalid')).toBeNull()
		expect(within(row).getByText('Agent')).toBeTruthy()
		expect(within(row).getByRole('button', { name: /, rôle de Agent debug$/ })).toBeTruthy()
	})

	it('is never found by its technical address', () => {
		renderTable({ list: [...members, agent] })
		fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'navis' } })
		expect(screen.queryByText('Agent debug')).toBeNull()
	})
})
