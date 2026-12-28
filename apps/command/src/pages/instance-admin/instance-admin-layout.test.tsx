import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// `InstanceAdminLayout` used to render the exact same "non autorisé"
// notice for a genuine non-Instance-Manager AND for a plain transport failure
// (network/500) on `amInstanceManager`, misreporting a dropped request as an
// access denial. This test locks in the fix: an errored query must render the
// error state, never the empty/not-authorized one.
const useQueryMock = vi.fn()
vi.mock('@tanstack/react-query', () => ({
	useQuery: (...args: unknown[]) => useQueryMock(...args),
}))

const useLocationMock = vi.fn((..._args: unknown[]) => '/instance-admin')
vi.mock('@tanstack/react-router', () => ({
	useLocation: (...args: unknown[]) => useLocationMock(...args),
	Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
	Outlet: () => null,
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		instanceAdmin: {
			amInstanceManager: { queryOptions: () => ({ queryKey: ['am'] }) },
			getStats: { queryOptions: () => ({ queryKey: ['stats'] }) },
		},
		organizationProvisioningInvite: { list: { queryOptions: () => ({ queryKey: ['invites'] }) } },
		feedback: { list: { queryOptions: () => ({ queryKey: ['feedback'] }) } },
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

function renderLayout() {
	return render(
		<I18nextProvider i18n={i18n}>
			<InstanceAdminLayout />
			<TitleWriter />
		</I18nextProvider>,
	)
}

describe('InstanceAdminLayout', () => {
	it('shows the error state (not "non autorisé") when the query fails', () => {
		useQueryMock.mockReturnValue({
			data: undefined,
			isLoading: false,
			isError: true,
			refetch: vi.fn(),
		})

		renderLayout()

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

		renderLayout()

		expect(screen.getByText(/réservée aux Gestionnaires d'instance/)).toBeTruthy()
	})

	it('renders nothing while loading', () => {
		useQueryMock.mockReturnValue({
			data: undefined,
			isLoading: true,
			isError: false,
			refetch: vi.fn(),
		})

		const { container } = renderLayout()

		expect(container.textContent).toBe('')
	})

	it('titles the page with an h1 and names the section in the browser tab', () => {
		useLocationMock.mockReturnValue('/instance-admin/organizations/invitations')
		useQueryMock.mockImplementation((options: { queryKey?: string[] }) => {
			const key = options.queryKey?.[0]
			if (key === 'am') return { data: { isInstanceManager: true }, isLoading: false }
			if (key === 'stats') return { data: { organizations: { total: 12 } } }
			if (key === 'invites') return { data: [{ status: 'pending' }, { status: 'used' }] }
			return { data: undefined }
		})

		renderLayout()

		expect(
			screen.getByRole('heading', { level: 1, name: "Administration d'instance" }),
		).toBeTruthy()
		expect(document.title).toBe("Organisations · Administration d'instance")
		// The Organisations tab carries its main action in the header.
		expect(screen.getByRole('link', { name: 'Inviter une Organisation' })).toBeTruthy()
		const subTabs = screen.getByRole('navigation', { name: 'Organisations' })
		expect(subTabs.textContent).toBe('Organisations 12Invitations 1')
	})

	it.each([
		['/instance-admin/organizations', true],
		['/instance-admin/organizations/invitations', true],
		['/instance-admin/organizations/org-1', false],
	])('shows « Inviter une Organisation » on %s: %s', (pathname, shown) => {
		useLocationMock.mockReturnValue(pathname)
		useQueryMock.mockImplementation((options: { queryKey?: string[] }) => {
			if (options.queryKey?.[0] === 'am') {
				return { data: { isInstanceManager: true }, isLoading: false }
			}
			return { data: undefined }
		})

		renderLayout()

		expect(screen.queryByRole('link', { name: 'Inviter une Organisation' }) !== null).toBe(shown)
	})
})
