import { Outlet, createRootRoute, createRoute, redirect } from '@tanstack/react-router'

import { AppShell } from '@/components/app-shell'
import { authClient } from '@/lib/auth-client'
import { retryTransient } from '@/lib/retry-transient'
import { trpcClient } from '@/lib/trpc'

// The two parent routes, apart from router.tsx so that route families living in
// their own file (organization-routes.tsx) can hang from them.
export const rootRoute = createRootRoute({ component: () => <Outlet /> })

export const appLayoutRoute = createRoute({
	getParentRoute: () => rootRoute,
	id: 'app-layout',
	// Both calls below go through `retryTransient`. This guard sits above the
	// ENTIRE App PC, so a single failed request here does not degrade one panel, it
	// takes down the shell and everything under it: every child route's loader is
	// skipped, no panel renders, and controls that wait on their own data (the POI
	// panel's "Point" button, gated on `poiTypes.length`) stay disabled forever. That
	// was an e2e failure, and it is equally a real-user failure — an
	// operator on a weak connection loses the whole app to one dropped request.
	//
	// A dropped request is not an answer. `getSession()` failing to *reach* the server
	// is not "you are logged out", and `commandAccess` failing is not "you lack
	// access" — but without a retry both were treated as fatal. The `redirect()`
	// throws below stay outside the retried call on purpose: they are answers, and
	// retrying them would be wrong.
	beforeLoad: async ({ location }) => {
		const { data } = await retryTransient(() => authClient.getSession())
		if (!data) {
			throw redirect({ to: '/login', search: { returnTo: location.href } })
		}
		// App PC is closed to a User whose only Operation roles are ACTEUR
		// (or who has no Operation): the gate is server-authoritative, so it can't be
		// bypassed by skipping the client screen. Evaluated at the layout so it covers
		// every App PC route beneath it.
		const { hasAccess } = await retryTransient(() =>
			trpcClient.operationMember.commandAccess.query(),
		)
		if (!hasAccess) {
			throw redirect({ to: '/no-command-access' })
		}
	},
	component: AppShell,
})
