import { createI18nInstance } from '@faufil/i18n'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// The « Invitations et QR codes » tab of Participants.
vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: undefined }),
	useMutation: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => {
	const procedure = { queryOptions: () => ({}), queryKey: () => [], mutationOptions: () => ({}) }
	const router = { list: procedure, revoke: procedure, resend: procedure, cancel: procedure }
	return {
		useTRPC: () => ({ operationJoinLink: router, operationInvitation: router }),
	}
})
// Stands in for the real window: opening it reports through `onOpenChange`, and it
// stays on screen for as long as its owner stays mounted.
vi.mock('./participants-add-people', () => ({
	ParticipantsAddPeople: ({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) => {
		const [open, setOpen] = useState(false)
		return (
			<>
				<button
					type="button"
					onClick={() => {
						setOpen(true)
						onOpenChange?.(true)
					}}
				>
					Créer un QR code
				</button>
				{open && <p>Fenêtre du QR code</p>}
			</>
		)
	},
}))
vi.mock('./public-links-section', () => ({ PublicLinksSection: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { InvitationsTab } = await import('./invitations-tab')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
afterEach(cleanup)

const joinLink = {
	id: 'jl-1',
	operationId: 'op',
	role: 'MEMBER',
	organizationId: 'org',
	attachToOrganization: false,
	createdAt: '2026-12-25T09:00:00.000Z',
	createdByName: 'Claire Vernet',
	createdByEmail: 'claire@example.org',
}
const invitation = { id: 'inv-1', email: 'paul@example.org', role: 'MEMBER' }

function tab({
	joinLinks = [] as unknown[] | undefined,
	invitations = [] as unknown[],
	canManageOps = true,
} = {}) {
	return (
		<I18nextProvider i18n={i18n}>
			<InvitationsTab
				operationId="op"
				operationIsTraining={false}
				joinLinks={joinLinks as never}
				invitations={invitations as never}
				publicLinks={[]}
				organizations={[{ id: 'org', name: 'APMD' }] as never}
				canManageOps={canManageOps}
				isOperationAdmin={canManageOps}
			/>
		</I18nextProvider>
	)
}
function renderTab(props: Parameters<typeof tab>[0] = {}) {
	return render(tab(props))
}

describe('InvitationsTab', () => {
	it('empty: « Aucun QR code actif » and « Créer un QR code », no heading', () => {
		renderTab()
		expect(screen.getByText('Aucun QR code actif')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Créer un QR code' })).toBeTruthy()
		expect(screen.queryByRole('heading')).toBeNull()
	})

	it('titles only the lists that have rows', () => {
		renderTab({ invitations: [invitation] })
		expect(screen.getByRole('heading', { name: 'Invitations en attente' })).toBeTruthy()
		expect(screen.queryByRole('heading', { name: 'QR codes actifs' })).toBeNull()
		expect(screen.queryByText('Aucun QR code actif')).toBeNull()
	})

	it('gives an Admin or an Editor the actions on each row', () => {
		renderTab({ joinLinks: [joinLink], invitations: [invitation] })
		expect(screen.getByRole('button', { name: 'Révoquer' })).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Renvoyer' })).toBeTruthy()
	})

	it('keeps the QR code window open once the QR code it created fills the list', () => {
		const { rerender } = renderTab()
		fireEvent.click(screen.getByRole('button', { name: 'Créer un QR code' }))
		rerender(tab({ joinLinks: [joinLink] }))
		expect(screen.getByText('Fenêtre du QR code')).toBeTruthy()
		expect(screen.getByRole('heading', { name: 'QR codes actifs' })).toBeTruthy()
	})

	// A Member is never sent the join links: `joinLinks` stays undefined.
	it('shows a Member the invitations without action, and no QR code claim', () => {
		renderTab({ joinLinks: undefined, invitations: [invitation], canManageOps: false })
		expect(screen.getByRole('heading', { name: 'Invitations en attente' })).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Renvoyer' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull()
		expect(screen.queryByText('Aucun QR code actif')).toBeNull()
	})

	it('tells a Member nothing about QR codes when no invitation is pending', () => {
		renderTab({ joinLinks: undefined, canManageOps: false })
		expect(screen.queryByText('Aucun QR code actif')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Créer un QR code' })).toBeNull()
	})
})
