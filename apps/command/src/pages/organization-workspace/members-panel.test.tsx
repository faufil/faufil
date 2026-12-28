import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// The Organization members panel: an Agent wears the "Agent" badge, and only an
// Admin finds « Un agent » under « Inviter » (an Editor can invite people, not Agents).
const members = [
	{ userId: 'u1', userName: 'Ada', userEmail: 'ada@example.test', role: 'ADMIN', isAgent: false },
	{
		userId: 'u2',
		userName: 'Agent debug',
		userEmail: 'a@agent.faufil.invalid',
		role: 'EDITOR',
		isAgent: true,
	},
].map((member) => ({ ...member, operations: [], userImage: null, agentCreatedByName: 'Ada' }))

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string }) => ({
		data: options.key === 'members' ? members : options.key === 'available' ? [] : [],
	}),
	useMutation: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@/lib/trpc', () => {
	const queries = (key: string) => ({
		queryOptions: () => ({ key }),
		queryKey: () => [key],
	})
	const mutation = { mutationOptions: () => ({}) }
	return {
		useTRPC: () => ({
			organizationMember: {
				list: queries('members'),
				updateRole: mutation,
				remove: mutation,
			},
			organizationInvitation: {
				list: queries('invitations'),
				create: mutation,
				resend: mutation,
				cancel: mutation,
			},
			organizationAgent: { listAvailable: queries('available'), add: mutation },
			session: {
				listMine: queries('sessions'),
				listForOrganizationMember: queries('sessions'),
				revokeForOrganizationMember: mutation,
			},
		}),
	}
})

vi.mock('@/components/field-app-install-link', () => ({ FieldAppInstallLink: () => null }))
vi.mock('@/components/create-entity-dialog', () => ({
	CreateEntityDialog: ({ label, open }: { label: string; open: boolean }) =>
		open ? <dialog open>{label}</dialog> : null,
}))
vi.mock('@/hooks/use-create-entity-dialog', () => ({
	useCreateEntityDialog: () => ({
		open: false,
		setOpen: vi.fn(),
		register: vi.fn(() => ({})),
		errors: {},
		isSubmitting: false,
		onSubmit: vi.fn(),
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { MembersPanel } = await import('./members-panel')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderPanel(role: 'ADMIN' | 'EDITOR') {
	return render(
		<I18nextProvider i18n={i18n}>
			<MembersPanel
				organizationId="org-1"
				currentUserId="u1"
				isAdmin={role === 'ADMIN'}
				canManage
			/>
		</I18nextProvider>,
	)
}

describe('MembersPanel agents', () => {
	it('badges an Agent and only the Agent', () => {
		renderPanel('ADMIN')
		expect(screen.getAllByText('Agent')).toHaveLength(1)
	})

	it('gives an Admin « Un agent » under « Inviter », which opens the Agent window', async () => {
		renderPanel('ADMIN')
		expect(screen.queryByRole('button', { name: 'Ajouter un agent' })).toBeNull()
		fireEvent.keyDown(screen.getByRole('button', { name: 'Inviter' }), { key: 'Enter' })
		expect(await screen.findByRole('menuitem', { name: /Une personne/ })).toBeTruthy()
		fireEvent.click(screen.getByRole('menuitem', { name: /Un agent/ }))
		expect(screen.getByRole('dialog').textContent).toBe('Ajouter un agent')
	})

	it('gives an Editor « Une personne » only', async () => {
		renderPanel('EDITOR')
		fireEvent.keyDown(screen.getByRole('button', { name: 'Inviter' }), { key: 'Enter' })
		const person = await screen.findByRole('menuitem', { name: /Une personne/ })
		expect(screen.queryByRole('menuitem', { name: /Un agent/ })).toBeNull()
		fireEvent.click(person)
		expect(screen.getByRole('dialog').textContent).toBe('Inviter')
	})
})
