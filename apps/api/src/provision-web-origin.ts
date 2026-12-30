// Resolve the web origin the activation (password-reset) link redirects to.
//
// The dev fallback to `http://localhost:5173` must never be used *silently* for a
// real instance: `provision:org` emails a real customer their activation link, and
// a missing `FAUFIL_WEB_ORIGIN` used to yield, without a word, a cleartext link to a
// local machine (and here a real email leaves the building).
//
// In production (`NODE_ENV=production`, set in apps/api/Dockerfile) a missing origin
// is therefore a hard, loud failure — nothing is created, nothing is sent. Local
// development keeps working with no extra configuration: outside production the
// localhost fallback is still used, but that branch is now *explicit*, reached on
// purpose rather than by accident. Kept db-free and pure so both branches are
// unit-tested without a database.

// Distinct from provision-org's own `ProvisionError` (which lives in a db-importing
// module) so this stays dependency-free; the CLI turns it into a clean `✗` message.
export class ProvisionWebOriginError extends Error {}

export function resolveProvisionWebOrigin(params: {
	// Raw `FAUFIL_WEB_ORIGIN` — may be a comma-separated list (see auth.ts), so the
	// first entry wins, mirroring how the API's own CORS/trustedOrigins read it.
	webOrigin: string | undefined
	// `process.env.NODE_ENV === 'production'` at the call site.
	isProduction: boolean
}): string {
	const explicit = params.webOrigin?.split(',')[0]?.trim()
	if (explicit) return explicit.replace(/\/+$/, '')

	if (params.isProduction) {
		throw new ProvisionWebOriginError(
			'FAUFIL_WEB_ORIGIN is not set. Refusing to build an activation link against a local dev ' +
				'origin (http://localhost:5173) for a real instance — the admin would be emailed a cleartext ' +
				'link to a local machine. Set FAUFIL_WEB_ORIGIN (e.g. https://faufil.app) and re-run.',
		)
	}
	return 'http://localhost:5173'
}
