import { createRoute } from '@tanstack/react-router'

import { OAuthConsentPage } from '@/pages/oauth-consent-page'
import { rootRoute } from '@/root-routes'

// The consent page the authorization server sends a person to
// (packages/db/src/auth-oauth-provider.ts, `CONSENT_PAGE_PATH`). Outside appLayoutRoute:
// a person with no access to the App Coordination can still authorize an Application.
// No `validateSearch`: the page reads the signed query as it came, untouched.
export const oauthConsentRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: '/oauth/consent',
	component: OAuthConsentPage,
})
