import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// Which "new Organization" affordance the list shows depends on the
// deployment mode and the caller's Instance Manager status: self-hosted gets
// the create button, a cloud Instance Manager gets a link to creation
// invitations, an ordinary cloud account gets neither.
type QueryKey = 'organization' | 'setup' | 'instanceAdmin'
const results: Record<QueryKey, unknown> = {
	organization: [],
	setup: undefined,
	instanceAdmin: undefined,
}

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: QueryKey }) => ({ data: results[options.key], isLoading: false }),
	useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock('@tanstack/react-router', () => ({
	Link: ({ children, to }: { children?: React.ReactNode; to: string }) => (
		<a href={to}>{children}</a>
	),
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		organization: {
			list: { queryOptions: () => ({ key: 'organization' }), queryKey: () => ['organization'] },
			create: { mutationOptions: () => ({}) },
		},
		setup: { status: { queryOptions: () => ({ key: 'setup' }) } },
		instanceAdmin: { amInstanceManager: { queryOptions: () => ({ key: 'instanceAdmin' }) } },
	}),
}))

vi.mock('@/components/create-entity-dialog', () => ({
	CreateEntityDialog: ({ label }: { label: string }) => <button type="button">{label}</button>,
}))
vi.mock('@/hooks/use-create-entity-dialog', () => ({
	useCreateEntityDialog: () => ({
		open: false,
		setOpen: vi.fn(),
		register: vi.fn(),
		setValue: vi.fn(),
		watch: vi.fn(),
		errors: {},
		isSubmitting: false,
		onSubmit: vi.fn(),
	}),
}))
vi.mock('@/components/image-upload-field', () => ({ ImageUploadField: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { OrganizationsPage } = await import('./organizations-page')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderPage(mode: 'cloud' | 'self-hosted', isInstanceManager: boolean) {
	results.setup = { deploymentMode: mode }
	results.instanceAdmin = { isInstanceManager }
	return render(
		<I18nextProvider i18n={i18n}>
			<OrganizationsPage />
		</I18nextProvider>,
	)
}

describe('OrganizationsPage new-organization affordance', () => {
	beforeEach(() => {
		results.organization = []
	})

	it('self-hosted: shows the create button', () => {
		renderPage('self-hosted', false)
		expect(screen.getByRole('button', { name: 'Créer une organisation' })).toBeTruthy()
		expect(screen.queryByText('Inviter une nouvelle organisation')).toBeNull()
	})

	it('cloud Instance Manager: shows the creation-invitations link, no create button', () => {
		renderPage('cloud', true)
		const link = screen.getByText('Inviter une nouvelle organisation').closest('a')
		expect(link?.getAttribute('href')).toBe('/instance-admin/organizations/invitations')
		expect(screen.queryByRole('button', { name: 'Créer une organisation' })).toBeNull()
	})

	it('cloud ordinary account: shows neither', () => {
		renderPage('cloud', false)
		expect(screen.queryByText('Inviter une nouvelle organisation')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Créer une organisation' })).toBeNull()
	})
})
