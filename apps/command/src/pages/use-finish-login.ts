import { getRouteApi, useNavigate } from '@tanstack/react-router'

import { analytics } from '@/lib/analytics'
import { LOGIN_ACTION } from '@/lib/analytics-events'
import { safeReturnTo } from '@/lib/return-to'

const routeApi = getRouteApi('/login')

/**
 * The last step of a login, by password or by code: counts it, then goes back to
 * `returnTo` (a path of the app, query and hash included, otherwise `/`).
 * `{ oauthRequestGoesOn: true }`: an Application's request goes on elsewhere.
 */
export function useFinishLogin(): (options?: { oauthRequestGoesOn?: boolean }) => Promise<void> {
	const navigate = useNavigate()
	const { returnTo } = routeApi.useSearch()
	return async ({ oauthRequestGoesOn = false } = {}) => {
		analytics.trackAction(LOGIN_ACTION)
		if (!oauthRequestGoesOn) await navigate({ href: safeReturnTo(returnTo) })
	}
}
