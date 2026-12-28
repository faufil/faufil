import { createMemoryHistory, createRouter } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/trpc', () => ({
	trpcClient: {
		operationMember: { commandAccess: { query: async () => ({ hasAccess: true }) } },
		instanceAdmin: { amExperimental: { query: async () => ({ experimental: true }) } },
	},
}))
vi.mock('@/lib/auth-client', () => ({
	authClient: { getSession: async () => ({ data: { user: {} } }) },
}))
vi.mock('@/components/app-shell', () => ({ AppShell: () => null }))
vi.mock('@/pages/organization-detail-page', () => {
	const Page = () => null
	return {
		OrganizationAssetStatusesTab: Page,
		OrganizationAssetTypesTab: Page,
		OrganizationDetailPage: Page,
		OrganizationIdentityTab: Page,
		OrganizationLayersTab: Page,
		OrganizationMembersTab: Page,
		OrganizationOperationsTab: Page,
		OrganizationPoiTypesTab: Page,
		OrganizationSettingsTab: Page,
		OrganizationTrackersTab: Page,
		OrganizationZoneTypesTab: Page,
	}
})
vi.mock('@/pages/organizations-page', () => ({ OrganizationsPage: () => null }))

const { organizationRoutes } = await import('./organization-routes')
const { appLayoutRoute, rootRoute } = await import('./root-routes')

async function land(path: string) {
	const router = createRouter({
		routeTree: rootRoute.addChildren([appLayoutRoute.addChildren([...organizationRoutes])]),
		history: createMemoryHistory({ initialEntries: [path] }),
	})
	await router.load()
	return router.state.location.pathname
}

// The addresses of the previous Organization menu keep working.
describe('legacy Organization addresses', () => {
	it.each([
		['', 'operations'],
		['/templates', 'models/asset-types'],
		['/layers', 'models/reference-layers'],
		['/trackers', 'hardware/trackers'],
		['/members', 'people'],
		['/settings', 'identity'],
		['/security', 'policies'],
		['/advanced', 'policies'],
	])('/organizations/:id%s redirects to %s', async (from, to) => {
		expect(await land(`/organizations/o1${from}`)).toBe(`/organizations/o1/${to}`)
	})
})
