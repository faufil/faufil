import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MemberRow } from './dialogs'

// A fake tRPC: every `x.y.queryOptions` / `mutationOptions` / `queryKey` answers from
// `server`, so the real « Ajouter des personnes » runs against it.
const server = vi.hoisted(() => ({
	queries: {} as Record<string, (input: unknown) => unknown>,
	calls: [] as [string, unknown][],
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('@/lib/trpc', () => {
	function node(path: string[]): unknown {
		return new Proxy(() => undefined, {
			get(_target, prop: string) {
				const key = path.join('.')
				if (prop === 'queryKey') return (input: unknown) => [key, input]
				if (prop === 'queryOptions') {
					return (input: unknown, options: object = {}) => ({
						queryKey: [key, input],
						queryFn: async () => (await server.queries[key]?.(input)) ?? [],
						...options,
					})
				}
				if (prop === 'mutationOptions') {
					return (options: object = {}) => ({
						mutationFn: (input: unknown) => {
							server.calls.push([key, input])
							return Promise.resolve({})
						},
						...options,
					})
				}
				return node([...path, prop])
			},
		})
	}
	return { useTRPC: () => node([]) }
})
const workspace = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('./workspace-context', () => ({ useOperationWorkspace: () => workspace.current }))

const { I18nextProvider } = await import('react-i18next')
const { ParticipantsAddPeople } = await import('./participants-add-people')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const me = {
	id: 'm-claire',
	operationId: 'op',
	userId: 'claire',
	userName: 'Claire Vernet',
	userEmail: 'claire@example.org',
	organizationId: 'org',
	role: 'ADMIN',
	isPublicLinkService: false,
	isAgent: false,
} as MemberRow

let queryClient: QueryClient

function renderButton(ws: Record<string, unknown> = {}, view: 'list' | 'qr' = 'list') {
	workspace.current = {
		operationId: 'op',
		operation: { id: 'op', type: 'REAL', owningOrganizationId: 'org' },
		members: [me],
		organizations: [{ id: 'org', name: 'APMD' }],
		myMembership: me,
		canManageOps: true,
		isOperationAdmin: true,
		readOnly: false,
		activeAssignments: [],
		assets: [],
		teams: [],
		...ws,
	}
	queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	render(
		<QueryClientProvider client={queryClient}>
			<I18nextProvider i18n={i18n}>
				<ParticipantsAddPeople view={view} />
			</I18nextProvider>
		</QueryClientProvider>,
	)
}

const addButton = () => screen.queryByRole('button', { name: 'Ajouter des personnes' })

beforeEach(() => {
	server.calls.length = 0
	server.queries = { 'operation.get': () => ({ name: 'Veille du massif', status: 'ACTIVE' }) }
})

describe('Paramètres > Participants: « Ajouter des personnes »', () => {
	it('is a primary button for an Admin or an Editor', () => {
		renderButton()
		expect(addButton()?.getAttribute('data-variant')).toBe('default')
		expect(addButton()).toHaveProperty('disabled', false)
	})

	it('is absent on a read-only Operation', () => {
		renderButton({ readOnly: true })
		expect(addButton()).toBeNull()
	})

	it('is absent for a Member', () => {
		renderButton({ canManageOps: false, myMembership: { ...me, role: 'MEMBER' } })
		expect(addButton()).toBeNull()
	})

	it('« Créer un QR code » opens the window on its QR code', async () => {
		renderButton({}, 'qr')
		await userEvent.click(screen.getByRole('button', { name: 'Créer un QR code' }))
		expect(screen.getByRole('dialog', { name: 'QR code ou lien' })).toBeTruthy()
	})

	it('opens the window, whose invitation reloads the lists behind the tab counters', async () => {
		renderButton()
		const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
		await userEvent.click(addButton() as HTMLElement)
		const window = screen.getByRole('dialog', { name: 'Ajouter des personnes' })
		expect(addButton()?.getAttribute('aria-expanded')).toBe('true')

		await userEvent.type(
			screen.getByRole('textbox', { name: 'Nom ou adresses e-mail' }),
			'paul@example.org',
		)
		await userEvent.click(screen.getByRole('button', { name: 'Inviter paul@example.org' }))
		await waitFor(() =>
			expect(server.calls).toContainEqual([
				'operationInvitation.create',
				expect.objectContaining({ operationId: 'op', email: 'paul@example.org' }),
			]),
		)
		expect(invalidate).toHaveBeenCalledWith({
			queryKey: ['operationInvitation.list', { operationId: 'op' }],
		})
		expect(window.isConnected).toBe(true)
	})
})
