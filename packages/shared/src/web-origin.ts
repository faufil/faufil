// `FAUFIL_WEB_ORIGIN` (packages/db/src/auth.ts's `trustedOrigins`, apps/api/src/index.ts's
// CORS check) is a comma-separated allow-list — `faufil.app` (App PC) + `faufil.org`
// (the separate navis-website marketing/waitlist site), see infra/k8s/configmap.yaml.
// Links sent to users (invitation emails) must resolve to exactly one origin, and
// specifically App PC's: `faufil.org` has none of the routes those links point at.
// App PC is always listed first (same convention as
// `apps/field/src/lib/server-profile.ts`'s `PRODUCTION_PROFILE.requestOrigin`), so this
// takes the first entry rather than interpolating the raw multi-origin string.
import { serverConfig } from '@faufil/domain'

export function getWebOrigin(): string {
	return serverConfig().webOrigins[0] ?? 'http://localhost:5173'
}
