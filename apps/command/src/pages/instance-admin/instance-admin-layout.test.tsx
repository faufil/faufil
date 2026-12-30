import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { type ReactNode, useEffect } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The instance administration shell: the access guard, the left menu with its
// numbers and its active entry, and the phone menu behind a button.
const useQueryMock = vi.fn()
vi.mock('@tanstack/react-query', () => ({
	useQuery: (...args: unknown[]) => useQueryMock(...args),
}))

let pathname = '/instance-admin'
vi.mock('@tanstack/react-router', () => ({
	useLocation: ({ select }: { select: (location: { pathname: string }) => string }) =>
		select({ pathname }),
	Link: ({
		children,
		to,
		'aria-current': ariaCurrent,
	}: {
		children: ReactNode
		to: string
		'aria-current'?: 'page'
	}) => (
		<a href={to} aria-current={ariaCurrent}>
			{children}
		</a>
	),
	Outlet: () => <Page />,
}))

let compact = false
let pageMounts = 0
function Page() {
	useEffect(() => {
		pageMounts += 1
	}, [])
	return <p>page</p>
}
vi.mock('@/lib/use-compact-layout', () => ({ useCompactLayout: () => compact }))

const options = (key: string) => ({ queryOptions: () => ({ queryKey: [key] }) })
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		instanceAdmin: { amInstanceManager: options('am'), getStats: options('stats') },
		organizationProvisioningInvite: { list: options('invites') },
		feedback: { list: options('feedback') },
		instanceAgent: { list: options('agents') },
		instanceApplication: { list: options('applications') },
		instanceApiKey: { list: options('apiKeys') },
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { InstanceAdminLayout } = await import('./instance-admin-layout')
const { useDocumentTitleWriter } = await import('@/lib/document-title')

// AppShell writes the browser tab title in the app.
function TitleWriter() {
	useDocumentTitleWriter('Faufil Coordination')
	return null
}

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	pathname = '/instance-admin'
	compact = false
})

const layout = () => (
	<I18nextProvider i18n={i18n}>
		<InstanceAdminLayout />
		<TitleWriter />
	</I18nextProvider>
)

const STATS = {
	organizations: { total: 12 },
	users: { total: 34 },
	operations: { byStatus: { ACTIVE: 7, PREPARING: 2, CLOSED: 40 } },
}

// An Instance Manager; every list answers with `data`, a missing one is still loading.
function allowed(data: Record<string, unknown> = {}) {
	useQueryMock.mockImplementation((queryOptions: { queryKey?: string[] }) => {
		const key = queryOptions.queryKey?.[0] ?? ''
		if (key === 'am') return { data: { isInstanceManager: true }, isLoading: false }
		return { data: data[key] }
	})
}

const menu = () => screen.getByRole('navigation', { name: "Administration d'instance" })
const entry = (name: string) => within(menu()).getByRole('link', { name: new RegExp(`^${name}`) })

describe('InstanceAdminLayout', () => {
	it('shows the error state (not "non autorisé") when the query fails', () => {
		useQueryMock.mockReturnValue({
			data: undefined,
			isLoading: false,
			isError: true,
			refetch: vi.fn(),
		})

		render(layout())

		expect(screen.getByText('Impossible de vérifier vos droits. Réessayez.')).toBeTruthy()
		expect(screen.queryByText(/réservée aux Gestionnaires d'instance/)).toBeNull()
		expect(screen.getByRole('button', { name: 'Réessayer' })).toBeTruthy()
	})

	it('shows "non autorisé" when the query succeeds and answers false', () => {
		useQueryMock.mockReturnValue({
			data: { isInstanceManager: false },
			isLoading: false,
			isError: false,
			refetch: vi.fn(),
		})

		render(layout())

		expect(screen.getByText(/réservée aux Gestionnaires d'instance/)).toBeTruthy()
		expect(screen.queryByRole('navigation')).toBeNull()
	})

	it('renders nothing while loading', () => {
		useQueryMock.mockReturnValue({ data: undefined, isLoading: true, isError: false })

		const { container } = render(layout())

		expect(container.textContent).toBe('')
	})

	it('lists every entry as a link, grouped, in menu order', () => {
		allowed()
		render(layout())

		const links = within(menu()).getAllByRole('link')
		expect(links.map((link) => link.getAttribute('href'))).toEqual([
			'/instance-admin',
			'/instance-admin/organizations',
			'/instance-admin/organizations/invitations',
			'/instance-admin/users',
			'/instance-admin/operations',
			'/instance-admin/field-supervision',
			'/instance-admin/journal/feedback',
			'/instance-admin/journal/actions',
			'/instance-admin/journal/registry',
			'/instance-admin/access/agents',
			'/instance-admin/access/applications',
			'/instance-admin/access/api-keys',
			'/instance-admin/server',
			'/instance-admin/server/data',
		])
		for (const group of ['Comptes', 'Activité', 'Accès externes', 'Serveur']) {
			expect(within(menu()).getByText(group)).toBeTruthy()
		}
		expect(screen.getByText('page')).toBeTruthy()
	})

	it.each([
		['/instance-admin', "Vue d'ensemble"],
		['/instance-admin/organizations/invitations', 'Invitations'],
		['/instance-admin/organizations/org-1', 'Organisations'],
		['/instance-admin/users/u-1', 'Utilisateurs'],
		['/instance-admin/server/data', 'Données'],
	])('marks the one active entry on %s', (path, name) => {
		pathname = path
		allowed()
		render(layout())

		const current = within(menu())
			.getAllByRole('link')
			.filter((link) => link.getAttribute('aria-current') === 'page')
		expect(current).toHaveLength(1)
		expect(current[0]?.textContent).toMatch(new RegExp(`^${name}`))
		expect(document.title).toBe(`${name} · Administration d'instance`)
	})

	it('shows the numbers once loaded, and no zero for Invitations and Retours', () => {
		allowed({
			stats: STATS,
			invites: [{ status: 'pending' }, { status: 'used' }],
			feedback: [],
			agents: [{}, {}, {}],
			applications: [],
			apiKeys: [{ revoked: false }, { revoked: true }],
		})
		render(layout())

		expect(entry('Organisations').textContent).toBe('Organisations12')
		expect(entry('Invitations').textContent).toBe('Invitations1')
		expect(entry('Utilisateurs').textContent).toBe('Utilisateurs34')
		expect(entry('Opérations').textContent).toBe('Opérations7')
		expect(entry('Retours').textContent).toBe('Retours')
		expect(entry('Agents').textContent).toBe('Agents3')
		expect(entry('Applications').textContent).toBe('Applications0')
		expect(entry("Clés d'API").textContent).toBe("Clés d'API1")
	})

	it('shows no number while a count is loading', () => {
		allowed({ invites: [], feedback: [{}, {}] })
		render(layout())

		expect(entry('Organisations').textContent).toBe('Organisations')
		expect(entry('Invitations').textContent).toBe('Invitations')
		expect(entry('Retours').textContent).toBe('Retours2')
	})

	it('puts the menu behind a button on a phone, and a chosen page closes it', () => {
		compact = true
		allowed()
		const { rerender } = render(layout())

		expect(screen.queryByRole('navigation')).toBeNull()
		expect(screen.getByText('page')).toBeTruthy()
		fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le menu' }))
		expect(within(screen.getByRole('dialog')).getAllByRole('link')).toHaveLength(14)

		pathname = '/instance-admin/users'
		rerender(layout())
		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('keeps the page mounted when the width crosses to the phone layout', () => {
		allowed()
		pageMounts = 0
		const { rerender } = render(layout())
		compact = true
		rerender(layout())

		expect(screen.getByRole('button', { name: 'Ouvrir le menu' })).toBeTruthy()
		expect(pageMounts).toBe(1)
	})
})
