import { Outlet, createRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'

import { TRACKER_TIERS } from '@/lib/filter-trackers'
import {
	LEGACY_SEGMENTS,
	type LegacySegment,
	legacyRedirectHref,
} from '@/lib/instance-admin-legacy-paths'
import { AuditLogPage } from '@/pages/instance-admin/audit-log-page'
import { DataPurgePage } from '@/pages/instance-admin/data-purge-page'
import { FeedbackInboxPage } from '@/pages/instance-admin/feedback-inbox-page'
import { FieldSupervisionDetailPage } from '@/pages/instance-admin/field-supervision-detail-page'
import { FieldSupervisionPage } from '@/pages/instance-admin/field-supervision-page'
import { InstanceAdminLayout } from '@/pages/instance-admin/instance-admin-layout'
import { InstanceAgentDetailPage } from '@/pages/instance-admin/instance-agent-detail-page'
import { InstanceAgentsPage } from '@/pages/instance-admin/instance-agents-page'
import { InstanceApiKeysPage } from '@/pages/instance-admin/instance-api-keys-page'
import { InstanceApplicationsPage } from '@/pages/instance-admin/instance-applications-page'
import { InstanceOperationDetailPage } from '@/pages/instance-admin/instance-operation-detail-page'
import { InstanceOperationJournalPage } from '@/pages/instance-admin/instance-operation-journal-page'
import { InstanceOperationsPage } from '@/pages/instance-admin/instance-operations-page'
import { InstanceOrganizationDetailPage } from '@/pages/instance-admin/instance-organization-detail-page'
import { InstanceOrganizationsPage } from '@/pages/instance-admin/instance-organizations-page'
import { InstanceOverviewPage } from '@/pages/instance-admin/instance-overview-page'
import { InstanceUserDetailPage } from '@/pages/instance-admin/instance-user-detail-page'
import { InstanceUsersPage } from '@/pages/instance-admin/instance-users-page'
import { OrgInvitesPage } from '@/pages/instance-admin/org-invites-page'
import { RecentActionsPage } from '@/pages/instance-admin/recent-actions-page'
import { ServerMetricsPage } from '@/pages/instance-admin/server-metrics-page'
import { appLayoutRoute } from '@/root-routes'
import {
	instanceUserViewSchema,
	operationStatusSchema,
	organizationAdoptionSortSchema,
	organizationTierSchema,
} from '@faufil/domain'

// "Administration d'instance": the section shell and its client-side Instance
// Manager guard. The menu is in lib/instance-admin-nav.ts.
const instanceAdminRoute = createRoute({
	getParentRoute: () => appLayoutRoute,
	path: '/instance-admin',
	component: InstanceAdminLayout,
})

// A pure layout so the list and its detail pages are separate routes and history
// entries, not a panel opening under the list.
const layout = <TPath extends string>(path: TPath) =>
	createRoute({ getParentRoute: () => instanceAdminRoute, path, component: () => <Outlet /> })

// Bare /instance-admin is the Vue d'ensemble itself.
const overviewRoute = createRoute({
	getParentRoute: () => instanceAdminRoute,
	path: '/',
	component: InstanceOverviewPage,
})

// Each old address (LEGACY_PATHS) redirects to its new place, search kept.
const legacy = <TPath extends LegacySegment>(path: TPath) =>
	createRoute({
		getParentRoute: () => instanceAdminRoute,
		path,
		beforeLoad: ({ location }) => {
			const href = legacyRedirectHref(location.href)
			if (href) throw redirect({ href, replace: true })
		},
	})
const legacyRoutes = LEGACY_SEGMENTS.map(legacy)

// The Statistiques tab is retired; its counters are the Vue d'ensemble's tuiles.
const statsRoute = createRoute({
	getParentRoute: () => instanceAdminRoute,
	path: 'stats',
	beforeLoad: () => {
		throw redirect({ to: '/instance-admin', replace: true })
	},
})

// Organisations: the directory, an Organization's fiche, the provisioning
// invitations. `create` opens the creation dialog; `email`/`tier` pre-fill it from
// the "À traiter" card's "Renvoyer".
const organizationsRoute = layout('organizations')
const organizationsListRoute = createRoute({
	getParentRoute: () => organizationsRoute,
	path: '/',
	validateSearch: z.object({
		sort: organizationAdoptionSortSchema.optional(),
		tier: organizationTierSchema.optional(),
	}),
	component: InstanceOrganizationsPage,
})
const organizationDetailRoute = createRoute({
	getParentRoute: () => organizationsRoute,
	path: '$organizationId',
	component: InstanceOrganizationDetailPage,
})
const invitationsRoute = createRoute({
	getParentRoute: () => organizationsRoute,
	path: 'invitations',
	validateSearch: z.object({
		create: z.boolean().optional(),
		email: z.string().optional(),
		tier: organizationTierSchema.optional(),
	}),
	component: OrgInvitesPage,
})

// Opérations. Filters live in the URL so they survive a visit to a detail page.
const operationsRoute = layout('operations')
const operationsListRoute = createRoute({
	getParentRoute: () => operationsRoute,
	path: '/',
	validateSearch: z.object({
		organizationId: z.string().optional(),
		status: operationStatusSchema.or(z.literal('ALL')).optional(), // none = the open ones
	}),
	component: InstanceOperationsPage,
})
const operationDetailRoute = createRoute({
	getParentRoute: () => operationsRoute,
	path: '$operationId',
	component: InstanceOperationDetailPage,
})
const operationJournalRoute = createRoute({
	getParentRoute: () => operationsRoute,
	path: '$operationId/journal',
	component: InstanceOperationJournalPage,
})

// Utilisateurs. The Gestionnaires d'instance are a view of the directory;
// `users/managers`, its own page until then, opens that view.
const usersRoute = layout('users')
const usersListRoute = createRoute({
	getParentRoute: () => usersRoute,
	path: '/',
	validateSearch: z.object({ view: instanceUserViewSchema.optional() }),
	component: InstanceUsersPage,
})
const managersRoute = createRoute({
	getParentRoute: () => usersRoute,
	path: 'managers',
	beforeLoad: () => {
		throw redirect({ to: '/instance-admin/users', search: { view: 'managers' }, replace: true })
	},
})
const userDetailRoute = createRoute({
	getParentRoute: () => usersRoute,
	path: '$userId',
	component: InstanceUserDetailPage,
})

// Terrain. The Organisation/Opération filters stay in the URL across a Tracker's
// detail and back. A Tracker is (Operation, Asset, User): `userId` stays a search
// param because an Organization Tracker has none. `from`/`to` stay
// strings: a `Date` here breaks every untyped `to: '.'` navigate() in the app.
const fieldRoute = layout('field-supervision')
const fieldListRoute = createRoute({
	getParentRoute: () => fieldRoute,
	path: '/',
	validateSearch: z.object({
		organizationId: z.string().optional(),
		operationId: z.string().optional(),
		tier: z.enum(TRACKER_TIERS).optional(),
	}),
	component: FieldSupervisionPage,
})
const fieldDetailRoute = createRoute({
	getParentRoute: () => fieldRoute,
	path: '$operationId/$assetId',
	validateSearch: z.object({
		userId: z.string().optional(),
		from: z.string().optional(),
		to: z.string().optional(),
	}),
	component: FieldSupervisionDetailPage,
})

// Journal: Retours (`open` pre-selects a report), Actions, Registre d'instance.
const journalRoute = layout('journal')
const feedbackRoute = createRoute({
	getParentRoute: () => journalRoute,
	path: 'feedback',
	validateSearch: z.object({ open: z.string().optional() }),
	component: FeedbackInboxPage,
})

const actionsRoute = createRoute({
	getParentRoute: () => journalRoute,
	path: 'actions',
	component: RecentActionsPage,
})
const registryRoute = createRoute({
	getParentRoute: () => journalRoute,
	path: 'registry',
	component: AuditLogPage,
})

// Accès externes: Agents and an Agent's fiche, Applications,
// Clés d'API.
const accessRoute = layout('access')
const agentsRoute = createRoute({
	getParentRoute: () => accessRoute,
	path: 'agents',
	component: () => <Outlet />,
})
const agentsListRoute = createRoute({
	getParentRoute: () => agentsRoute,
	path: '/',
	component: InstanceAgentsPage,
})
const agentDetailRoute = createRoute({
	getParentRoute: () => agentsRoute,
	path: '$agentUserId',
	component: InstanceAgentDetailPage,
})
const applicationsRoute = createRoute({
	getParentRoute: () => accessRoute,
	path: 'applications',
	component: InstanceApplicationsPage,
})
const apiKeysRoute = createRoute({
	getParentRoute: () => accessRoute,
	path: 'api-keys',
	component: InstanceApiKeysPage,
})

// Serveur: Santé (node-exporter metrics), Données (purge).
const serverRoute = layout('server')
const healthRoute = createRoute({
	getParentRoute: () => serverRoute,
	path: '/',
	component: ServerMetricsPage,
})
const dataRoute = createRoute({
	getParentRoute: () => serverRoute,
	path: 'data',
	component: DataPurgePage,
})

export const instanceAdminRouteTree = instanceAdminRoute.addChildren([
	overviewRoute,
	statsRoute,
	...legacyRoutes,
	organizationsRoute.addChildren([
		organizationsListRoute,
		invitationsRoute,
		organizationDetailRoute,
	]),
	operationsRoute.addChildren([operationsListRoute, operationDetailRoute, operationJournalRoute]),
	usersRoute.addChildren([usersListRoute, managersRoute, userDetailRoute]),
	fieldRoute.addChildren([fieldListRoute, fieldDetailRoute]),
	journalRoute.addChildren([feedbackRoute, actionsRoute, registryRoute]),
	accessRoute.addChildren([
		agentsRoute.addChildren([agentsListRoute, agentDetailRoute]),
		applicationsRoute,
		apiKeysRoute,
	]),
	serverRoute.addChildren([healthRoute, dataRoute]),
])
