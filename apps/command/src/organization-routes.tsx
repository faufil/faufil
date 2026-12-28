import { createRoute, redirect } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { RouteNotFound } from '@/components/route-not-found'
import { retryTransient } from '@/lib/retry-transient'
import { trpcClient } from '@/lib/trpc'
import { OrganizationConsumptionTab } from '@/pages/organization-consumption-tab'
import {
	OrganizationAssetStatusesTab,
	OrganizationAssetTypesTab,
	OrganizationDetailPage,
	OrganizationLayersTab,
	OrganizationMembersTab,
	OrganizationOperationsTab,
	OrganizationPoiTypesTab,
	OrganizationSettingsTab,
	OrganizationTrackersTab,
	OrganizationZoneTypesTab,
} from '@/pages/organization-detail-page'
import { OrganizationIdentityTab } from '@/pages/organization-identity-tab'
import { OrganizationsPage } from '@/pages/organizations-page'
import { appLayoutRoute } from '@/root-routes'

// The list itself, without the single-Organization redirect of `/`:
// a member of exactly one Organization could otherwise never reach it (nor the
// "create" action it carries). `/` keeps its direct landing.
const organizationsListRoute = createRoute({
	getParentRoute: () => appLayoutRoute,
	path: '/organizations',
	component: OrganizationsPage,
})

// A bad tab under a real Organization (`/organizations/$id/bogus`) is
// exactly what the issue reported: the default not-found bounced all the way
// to the organizations list even though the Organization itself is right
// there. `notFoundComponent` here only fires when no *child* of this route
// matches — OrganizationDetailPage's own `organization === null` guard
// already handles "the Organization itself doesn't exist" before its Outlet
// (and this fallback) ever renders, so `organizationId` below is always real.
function OrganizationSubRouteNotFound() {
	const { t } = useTranslation()
	const { organizationId } = organizationDetailRoute.useParams()
	return (
		<RouteNotFound
			backLink={{ to: '/organizations/$organizationId', params: { organizationId } }}
			backLabel={t('common.notFoundBackOrganization')}
		/>
	)
}

const organizationDetailRoute = createRoute({
	getParentRoute: () => appLayoutRoute,
	path: '/organizations/$organizationId',
	component: OrganizationDetailPage,
	notFoundComponent: OrganizationSubRouteNotFound,
})

// Each Organization workspace page is a URL segment under the detail
// route and renders into the parent's Outlet (the workspace menu).
const page = <TPath extends string>(path: TPath, component: () => React.ReactNode) =>
	createRoute({ getParentRoute: () => organizationDetailRoute, path, component })

// "Balises" is work in progress: bounce a non-experimental
// account to Opérations, interface-only (no tRPC guard on `amExperimental`).
const organizationTrackersRoute = createRoute({
	getParentRoute: () => organizationDetailRoute,
	path: 'hardware/trackers',
	beforeLoad: async ({ params }) => {
		const { experimental } = await retryTransient(() =>
			trpcClient.instanceAdmin.amExperimental.query(),
		)
		if (!experimental) {
			throw redirect({ to: '/organizations/$organizationId/operations', params })
		}
	},
	component: OrganizationTrackersTab,
})

// The addresses of the previous menu keep working (bookmarks, links in
// e-mails). The bare /organizations/$organizationId lands on Operations.
const legacy = <TPath extends string>(
	path: TPath,
	to:
		| '/organizations/$organizationId/operations'
		| '/organizations/$organizationId/people'
		| '/organizations/$organizationId/models/asset-types'
		| '/organizations/$organizationId/models/reference-layers'
		| '/organizations/$organizationId/hardware/trackers'
		| '/organizations/$organizationId/identity'
		| '/organizations/$organizationId/policies',
) =>
	createRoute({
		getParentRoute: () => organizationDetailRoute,
		path,
		beforeLoad: ({ params }) => {
			// A built `href`: the router cannot type params for a path chosen at runtime.
			const { organizationId } = params as { organizationId: string }
			throw redirect({ href: to.replace('$organizationId', organizationId), replace: true })
		},
	})

export const organizationRoutes = [
	organizationsListRoute,
	organizationDetailRoute.addChildren([
		legacy('/', '/organizations/$organizationId/operations'),
		legacy('templates', '/organizations/$organizationId/models/asset-types'),
		legacy('layers', '/organizations/$organizationId/models/reference-layers'),
		legacy('trackers', '/organizations/$organizationId/hardware/trackers'),
		legacy('members', '/organizations/$organizationId/people'),
		legacy('settings', '/organizations/$organizationId/identity'),
		legacy('security', '/organizations/$organizationId/policies'),
		legacy('advanced', '/organizations/$organizationId/policies'),
		page('operations', OrganizationOperationsTab),
		page('people', OrganizationMembersTab),
		page('models/asset-types', OrganizationAssetTypesTab),
		page('models/poi-types', OrganizationPoiTypesTab),
		page('models/zone-types', OrganizationZoneTypesTab),
		page('models/statuses', OrganizationAssetStatusesTab),
		page('models/reference-layers', OrganizationLayersTab),
		page('identity', OrganizationIdentityTab),
		page('consumption', OrganizationConsumptionTab),
		page('policies', OrganizationSettingsTab),
		organizationTrackersRoute,
	]),
] as const
