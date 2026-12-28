import { useQuery } from '@tanstack/react-query'
import { Outlet, getRouteApi } from '@tanstack/react-router'

import { OrgSidebarNav } from '@/components/org-sidebar-nav'
import { RouteNotFound } from '@/components/route-not-found'
import { authClient } from '@/lib/auth-client'
import { canManageOrg, isOrgAdmin } from '@/lib/authorization'
import { useTitleContext } from '@/lib/document-title'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'

import { LayersPanel } from './organization-workspace/layers-panel'
import { MembersPanel } from './organization-workspace/members-panel'
import { OperationsPanel } from './organization-workspace/operations-panel'
import { OrganizationBlockedBanner } from './organization-workspace/organization-blocked-banner'
import { PhoneOrganizationLayout } from './organization-workspace/phone-organization-layout'
import { PoliciesPanel } from './organization-workspace/policies-panel'
import { TemplatesPanel, type TemplatesSection } from './organization-workspace/templates-panel'
import { TrackersPanel } from './organization-workspace/trackers-panel'

// Params ($organizationId) live on the parent route and flow down to the tab
// children, so both the layout and every tab read them through this one api.
const routeApi = getRouteApi('/app-layout/organizations/$organizationId')

// Parent layout: the Organization shell — sidebar (its active tab
// derived from the route) + breadcrumb — with the tab panels rendered into the
// Outlet by the child routes below. What is common to every tab (the Organization
// query, the header, membership) stays here; nothing tab-specific does.
export function OrganizationDetailPage() {
	const trpc = useTRPC()
	const { organizationId } = routeApi.useParams()

	const { data: organization } = useQuery(
		trpc.organization.get.queryOptions({ id: organizationId }),
	)
	useTitleContext(organization?.name)
	const compact = useCompactLayout()

	// `organization.get` answers a missing id with `data: null` (never a
	// thrown NOT_FOUND), so this used to fall through the old `if (!organization)
	// return null` and leave a blank pane forever: `data` is `undefined` while
	// still loading and `null` once the lookup confirms the Organization does
	// not exist — only the latter should show the not-found page.
	if (organization === null) return <RouteNotFound />
	if (!organization) return null
	// No map here to keep mounted: the phone gets its own tree.
	if (compact) return <PhoneOrganizationLayout organization={organization} />

	return (
		<div className="flex min-h-0 flex-1">
			<OrgSidebarNav organization={organization} />

			<div className="flex min-w-0 flex-1 flex-col overflow-y-auto px-8 py-6">
				<div className="flex w-full max-w-5xl flex-col gap-5">
					<OrganizationBlockedBanner blockedAt={organization.blockedAt} />
					<Outlet />
				</div>
			</div>
		</div>
	)
}

// Small hook shared by the tabs: the Organization (cached by the parent's own
// query) plus the derived write permission. Returns null until it resolves.
export function useOrganizationTab() {
	const trpc = useTRPC()
	const { organizationId } = routeApi.useParams()
	const { data: organization } = useQuery(
		trpc.organization.get.queryOptions({ id: organizationId }),
	)
	return { organizationId, organization, canManage: canManageOrg(organization?.myRole) }
}

export function OrganizationOperationsTab() {
	const { organizationId, organization, canManage } = useOrganizationTab()
	if (!organization) return null
	return (
		<OperationsPanel
			organizationId={organizationId}
			canManage={canManage}
			trial={organization.tier === 'TRIAL'}
			trialDeletionAt={organization.trialDeletionAt}
		/>
	)
}

function OrganizationModelsTab({ section }: { section: TemplatesSection }) {
	const { organizationId, organization, canManage } = useOrganizationTab()
	if (!organization) return null
	return <TemplatesPanel organizationId={organizationId} canManage={canManage} section={section} />
}

export const OrganizationAssetTypesTab = () => <OrganizationModelsTab section="asset-types" />
export const OrganizationPoiTypesTab = () => <OrganizationModelsTab section="poi-types" />
export const OrganizationZoneTypesTab = () => <OrganizationModelsTab section="zone-types" />
export const OrganizationAssetStatusesTab = () => <OrganizationModelsTab section="asset-statuses" />

export function OrganizationTrackersTab() {
	const { organizationId, organization, canManage } = useOrganizationTab()
	if (!organization) return null
	return <TrackersPanel organizationId={organizationId} canManage={canManage} />
}

export function OrganizationLayersTab() {
	const { organizationId, organization } = useOrganizationTab()
	if (!organization) return null
	return <LayersPanel organizationId={organizationId} canManage={isOrgAdmin(organization.myRole)} />
}

export function OrganizationMembersTab() {
	const { organizationId, organization, canManage } = useOrganizationTab()
	const { data: session } = authClient.useSession()
	if (!organization) return null
	return (
		<MembersPanel
			organizationId={organizationId}
			currentUserId={session?.user.id}
			canManage={canManage}
			// Session revocation is Admin-only, narrower
			// than `canManage` (Admin+Éditeur, the role-change/remove gate above).
			isAdmin={organization.myRole === 'ADMIN'}
		/>
	)
}

export function OrganizationSettingsTab() {
	const { organization } = useOrganizationTab()
	if (!organization) return null
	return <PoliciesPanel organization={organization} />
}
