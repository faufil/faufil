import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// Participants on a phone: no table, one row per person, with the same controls.
const member = (userId: string, userName: string, role: string, organizationId: string) => ({
	userId,
	userName,
	userEmail: `${userId}@example.test`,
	role,
	organizationId,
	isPublicLinkService: false,
	isAgent: false,
})
const members = [
	member('u-ada', 'Ada', 'ADMIN', 'org-val'),
	member('u-mal', 'Malik Benali', 'MEMBER', 'org-val'),
	member('u-elo', 'Élodie Roux', 'OBSERVER', 'org-marais'),
]

vi.mock('@/lib/use-compact-layout', () => ({ useCompactLayout: () => true }))
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => {
	const procedure = { queryOptions: () => ({}), queryKey: () => [], mutationOptions: () => ({}) }
	return { useTRPC: () => ({ operationMember: { list: procedure, updateRole: procedure } }) }
})

const { I18nextProvider } = await import('react-i18next')
const { OperationMembersTable, moyenLookup } = await import('../operation-members-table')
const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
})

describe('Participants on a phone', () => {
	it('shows each person as a row: role, Organisation and Moyen in one line, the ⋯ menu aside', () => {
		render(
			<I18nextProvider i18n={i18n}>
				<OperationMembersTable
					operationId="op-1"
					members={members as never}
					organizationName={(id) => (id === 'org-val' ? 'Secours du Val' : 'Marais Vivants')}
					moyenOf={moyenLookup(
						[{ userId: 'u-mal', assetId: 'a-1', assetName: 'Binôme 2' }],
						[{ id: 'a-1', assetTypeId: 't-1' }],
						[{ id: 't-1', icon: 'Truck' }],
					)}
					currentUserId="u-ada"
					myMembership={(members[0] ?? null) as never}
					onRemove={vi.fn()}
				/>
			</I18nextProvider>,
		)
		expect(screen.queryByRole('table')).toBeNull()
		const malik = screen.getAllByRole('listitem').find((li) => li.textContent?.includes('Malik'))
		if (!malik) throw new Error('no row for Malik')
		expect(malik.textContent).toContain('Secours du Val · Binôme 2')
		within(malik).getByRole('button', { name: 'Membre, rôle de Malik Benali' })
		within(malik).getByRole('button', { name: 'Actions pour Malik Benali' })
	})
})
