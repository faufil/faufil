import { createRoute, createRouter, redirect } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { RouteError } from '@/components/route-error'
import { RouteNotFound } from '@/components/route-not-found'
import { instanceAdminRouteTree } from '@/instance-admin-routes'
import { cameraSearchSchema } from '@/lib/camera-search-schema'
import { replaySearchSchema } from '@/lib/replay-start-at'
import { retryTransient } from '@/lib/retry-transient'
import { redirectFromLoginToSetup, redirectFromSetupToLogin } from '@/lib/setup-guard'
import { trpcClient } from '@/lib/trpc'
import { oauthConsentRoute } from '@/oauth-consent-route'
import { organizationRoutes } from '@/organization-routes'
import { InvitationPage } from '@/pages/invitation-page'
import { LoginPage, loginSearchSchema } from '@/pages/login-page'
import { MyOperationsPage } from '@/pages/my-operations-page'
import { NoCommandAccessPage } from '@/pages/no-command-access-page'
import {
	OperationDetailPage,
	OperationEquipesTab,
	OperationJournalTab,
	OperationMapLayout,
	OperationMessagesTab,
	OperationPoiTab,
	OperationTimeTravelTab,
} from '@/pages/operation-detail-page'
import { assetSheetSearchSchema } from '@/pages/operation-workspace/asset-sheet/asset-sheet-search'
import { filesSearchSchema } from '@/pages/operation-workspace/files-tab-helpers'
import { OperationCalquesTab } from '@/pages/operation-workspace/layers-panel/operation-calques-tab'
import { OperationFilesTab } from '@/pages/operation-workspace/operation-files-tab'
import { ParametresLayout } from '@/pages/operation-workspace/parametres-layout'
import { parametresRoutes } from '@/pages/operation-workspace/parametres-routes'
import { phonePlusRoute } from '@/pages/operation-workspace/phone/phone-plus-route'
import { messagesSearchSchema } from '@/pages/operation-workspace/phone/phone-thread-search'
import { OperationRoutingTab } from '@/pages/operation-workspace/routing/routing-tab'
import { OrgInvitePage } from '@/pages/org-invite-page'
import { OrganizationInvitationPage } from '@/pages/organization-invitation-page'
import { OrganizationsPage } from '@/pages/organizations-page'
import { ProfilePage } from '@/pages/profile-page'
import { PublicOperationPage } from '@/pages/public-operation/public-operation-page'
import { ResetPasswordPage } from '@/pages/reset-password-page'
import { SetupPage } from '@/pages/setup-page'
import { SmsPage } from '@/pages/sms-page/sms-page'
import { appLayoutRoute, rootRoute } from '@/root-routes'

const loginRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: '/login',
	validateSearch: loginSearchSchema,
	beforeLoad: redirectFromLoginToSetup,
	component: LoginPage,
})

// The self-hosted first-run wizard, public like loginRoute.
const setupRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: '/setup',
	beforeLoad: redirectFromSetupToLogin,
	component: SetupPage,
})

const resetPasswordRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: '/reset-password',
	// `context=activation`/`organizationName` distinguish a new-organization
	// activation link (apps/api/scripts/provision-org.ts) from a genuine
	// forgot-password link (login-page.tsx) — see reset-password-page-helpers.ts.
	// `organizationName` is absent on the genuine forgot-password path.
	// `email` is carried by both (provision-org.ts's admin email, or the address
	// the user typed on the "Mot de passe oublié" form) so the reset screen never
	// has to ask for it again.
	validateSearch: z.object({
		token: z.string().optional(),
		context: z.string().optional(),
		organizationName: z.string().optional(),
		email: z.string().optional(),
	}),
	component: ResetPasswordPage,
})

// Outside appLayoutRoute: viewable before the invitee logs in.
const invitationRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: '/invitations/$invitationId',
	component: InvitationPage,
})

const organizationInvitationRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: '/organization-invitations/$invitationId',
	component: OrganizationInvitationPage,
})

// The Organization provisioning invite's claim screen. Public,
// like organizationInvitationRoute above: opened by a brand-new tester with no
// account and no session at all yet.
const orgInviteRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: '/org-invite/$inviteId',
	component: OrgInvitePage,
})

// The public demo-Operation link. Outside appLayoutRoute: the visitor has no
// session, exchanges the URL fragment for one (public-operation-page.tsx), and reaches no other
// tab since none is declared under this route (public-operation-workspace.tsx).
const publicOperationRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: '/p/$operationId',
	component: PublicOperationPage,
})

// The App PC access blocking screen, outside appLayoutRoute (which redirects here).
const noCommandAccessRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: '/no-command-access',
	component: NoCommandAccessPage,
})

const indexRoute = createRoute({
	getParentRoute: () => appLayoutRoute,
	path: '/',
	// A member of exactly one Organization has nothing to choose: skip straight to it.
	// Zero or several Organizations still land on the list (nothing to redirect to, or a choice).
	beforeLoad: async () => {
		const organizations = await retryTransient(() => trpcClient.organization.list.query())
		if (organizations.length === 1) {
			throw redirect({
				to: '/organizations/$organizationId',
				params: { organizationId: organizations[0].id },
			})
		}
	},
	component: OrganizationsPage,
})

// Same reasoning as OrganizationSubRouteNotFound above, for a bad tab
// under a real Operation. OperationDetailPage's own `operationNotFound` guard
// (workspace-context.tsx) handles "the Operation itself doesn't exist" before
// this fallback's Outlet ever renders, so `operationId` below is always real.
function OperationSubRouteNotFound() {
	const { t } = useTranslation()
	const { operationId } = operationDetailRoute.useParams()
	return (
		<RouteNotFound
			backLink={{ to: '/operations/$operationId', params: { operationId } }}
			backLabel={t('common.notFoundBackOperation')}
		/>
	)
}

const operationDetailRoute = createRoute({
	getParentRoute: () => appLayoutRoute,
	path: '/operations/$operationId',
	// Camera position, undefined until the map moved or a link carried one. Bad
	// values are caught instead of failing the route (cameraSearchSchema).
	validateSearch: cameraSearchSchema,
	component: OperationDetailPage,
	notFoundComponent: OperationSubRouteNotFound,
})

// The workspace tabs are URL segments; the map tabs share a pathless layout that
// keeps one map mounted (the phone's « Plus » too). `parametres` has no map.
const operationMapLayoutRoute = createRoute({
	getParentRoute: () => operationDetailRoute,
	id: 'operation-map-layout',
	component: OperationMapLayout,
})

const operationEquipesRoute = createRoute({
	getParentRoute: () => operationMapLayoutRoute,
	path: 'equipes',
	validateSearch: assetSheetSearchSchema, // `?asset=…&tab=…`, the sheet of a Moyen
	component: OperationEquipesTab,
})

const operationPoiRoute = createRoute({
	getParentRoute: () => operationMapLayoutRoute,
	path: 'poi',
	component: OperationPoiTab,
})

const operationRoutingRoute = createRoute({
	getParentRoute: () => operationMapLayoutRoute,
	path: 'routing',
	component: OperationRoutingTab,
})

const operationCalquesRoute = createRoute({
	getParentRoute: () => operationMapLayoutRoute,
	path: 'calques',
	component: OperationCalquesTab,
})

const operationMessagesRoute = createRoute({
	getParentRoute: () => operationMapLayoutRoute,
	path: 'messages',
	validateSearch: messagesSearchSchema, // `?fil=…`, the conversation open on a phone
	component: OperationMessagesTab,
})

const operationFilesRoute = createRoute({
	getParentRoute: () => operationMapLayoutRoute,
	path: 'files',
	validateSearch: filesSearchSchema, // The filters of the Fichiers tab
	component: OperationFilesTab,
})

const operationJournalRoute = createRoute({
	getParentRoute: () => operationMapLayoutRoute,
	path: 'journal',
	component: OperationJournalTab,
})

// Same redirect shape as organizationTrackersRoute above. `?at=`.
const operationTimeTravelRoute = createRoute({
	getParentRoute: () => operationMapLayoutRoute,
	path: 'timeTravel',
	validateSearch: replaySearchSchema,
	beforeLoad: async ({ params, search }) => {
		const { experimental } = await retryTransient(() =>
			trpcClient.instanceAdmin.amExperimental.query(),
		)
		if (!experimental) {
			throw redirect({ to: '/operations/$operationId/equipes', params, search })
		}
	},
	component: OperationTimeTravelTab,
})

const operationParametresRoute = createRoute({
	getParentRoute: () => operationDetailRoute,
	path: 'parametres',
	component: ParametresLayout,
})

// Bare /operations/$operationId lands on Pilotage, with the camera search params.
const operationDetailIndexRoute = createRoute({
	getParentRoute: () => operationDetailRoute,
	path: '/',
	beforeLoad: ({ params, search }) => {
		throw redirect({ to: '/operations/$operationId/equipes', params, search })
	},
})

const profileRoute = createRoute({
	getParentRoute: () => appLayoutRoute,
	path: '/profile',
	component: ProfilePage,
})

const myOperationsRoute = createRoute({
	getParentRoute: () => appLayoutRoute,
	path: '/my-operations',
	component: MyOperationsPage,
})

// A link received by SMS, without the App Terrain. Under appLayoutRoute: a
// person signed out goes through the login page and comes back with the hash (`location.href`).
const smsRoute = createRoute({
	getParentRoute: () => appLayoutRoute,
	path: '/sms',
	component: SmsPage,
})

const routeTree = rootRoute.addChildren([
	loginRoute,
	setupRoute,
	resetPasswordRoute,
	invitationRoute,
	organizationInvitationRoute,
	orgInviteRoute,
	publicOperationRoute,
	noCommandAccessRoute,
	oauthConsentRoute,
	appLayoutRoute.addChildren([
		indexRoute,
		...organizationRoutes,
		operationDetailRoute.addChildren([
			operationDetailIndexRoute,
			operationParametresRoute.addChildren(parametresRoutes(operationParametresRoute)),
			operationMapLayoutRoute.addChildren([
				operationEquipesRoute,
				operationPoiRoute,
				operationRoutingRoute,
				operationCalquesRoute,
				operationMessagesRoute,
				operationFilesRoute,
				operationJournalRoute,
				operationTimeTravelRoute,
				phonePlusRoute(operationMapLayoutRoute),
			]),
		]),
		profileRoute,
		myOperationsRoute,
		smsRoute,
		instanceAdminRouteTree,
	]),
])

// `defaultErrorComponent` applies to every route that does not define its own,
// which is all of them today. Without it a route that throws (one failed request is
// enough) falls through to the router's internal catch boundary and leaves a blank pane
// with no message and no way back — the router logs a warning saying exactly that.
//
// `defaultNotFoundComponent`, same idea for an unmatched URL: without it
// TanStack Router falls back to its own bare "Not Found" text, in English. A
// thin wrapper (rather than passing `RouteNotFound` directly) because its
// optional `backLink`/`backLabel` props share nothing with TanStack's
// `NotFoundRouteProps`, which TypeScript's weak-type check then rejects.
function DefaultRouteNotFound() {
	return <RouteNotFound />
}

export const router = createRouter({
	routeTree,
	defaultErrorComponent: RouteError,
	defaultNotFoundComponent: DefaultRouteNotFound,
})

declare module '@tanstack/react-router' {
	interface Register {
		router: typeof router
	}
}
