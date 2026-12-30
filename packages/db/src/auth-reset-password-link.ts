// The address a password-reset email carries.
//
// Better Auth emails `{baseURL}/reset-password/:token?callbackURL=<redirectTo>`, which
// redirects to `redirectTo?token=...`. Older App Terrain builds ask for
// `faufil://reset-password`, and any app on the phone can declare `faufil://`, so the token
// could land in another app. The email now never leads to a custom scheme:
//
// - App Terrain up to date asks for the verified https address: the email carries it
//   with the token, and only App Terrain opens it (AASA, assetlinks.json).
// - An older App Terrain still asks for `faufil://reset-password`: the
//   request is accepted, but the email leads to App Coordination's /reset-password page
//   of the same instance, in the browser.
// - App Coordination and activation links (provision-org) keep Better Auth's link.

import {
	LEGACY_RESET_PASSWORD_DEEP_LINK,
	RESET_PASSWORD_UNIVERSAL_LINK,
	UNIVERSAL_LINK_DOMAIN,
} from '@faufil/domain'

const UNIVERSAL_LINK_ORIGIN = `https://${UNIVERSAL_LINK_DOMAIN}`

// Matched on its last segment so a change of Better Auth's `basePath` or of where
// apps/api mounts `auth.handler` does not silently stop trusting the address.
const REQUEST_PASSWORD_RESET_SEGMENT = '/request-password-reset'

export function resetPasswordEmailLink(input: {
	betterAuthUrl: string
	token: string
	email: string
	config: { webOrigins: ReadonlyArray<string> }
}): string {
	const { betterAuthUrl: url, token, email } = input
	const { webOrigins } = input.config
	const callbackURL = new URL(url).searchParams.get('callbackURL') ?? ''
	const query = `?token=${encodeURIComponent(token)}`
	const target = parseAbsolute(callbackURL)
	if (!target) return url
	if (target.origin === UNIVERSAL_LINK_ORIGIN) return `${RESET_PASSWORD_UNIVERSAL_LINK}${query}`
	if (target.protocol === 'https:' || target.protocol === 'http:') return url
	// A custom scheme: the legacy App Terrain, or anything else that passed
	// `trustedOrigins` by prefix. App Coordination's page reads the same `token`, and
	// `email` spares retyping it, like its own form does (login-page.tsx).
	const webOrigin = webOrigins[0]
	if (!webOrigin) throw new Error('[auth] FAUFIL_WEB_ORIGIN is empty: no reset page to link to')
	return `${webOrigin}/reset-password?${new URLSearchParams({ email, token }).toString()}`
}

function parseAbsolute(value: string): URL | null {
	// Relative callbackURLs resolve against the API (Better Auth's own behaviour).
	if (value === '' || value.startsWith('/')) return null
	try {
		return new URL(value)
	} catch {
		return null
	}
}

// Better Auth checks `redirectTo` against these. For an https entry it compares the
// origin only, so trusting the verified address means trusting
// `https://field.faufil.org` as a whole: as a redirect or callback URL, and as the
// Origin header of a request carrying cookies. Scoped to the one request that needs it.
// `faufil://reset-password` stays so installed apps can still ask (it matches that
// scheme and host only).
export function resetPasswordTrustedOrigins(
	webOrigins: ReadonlyArray<string>,
	request: Request | undefined,
): Array<string> {
	const base = [...webOrigins, LEGACY_RESET_PASSWORD_DEEP_LINK]
	if (!request || !isRequestPasswordReset(request)) return base
	return [...base, UNIVERSAL_LINK_ORIGIN]
}

function isRequestPasswordReset(request: Request): boolean {
	try {
		return (
			request.method === 'POST' &&
			new URL(request.url).pathname.endsWith(REQUEST_PASSWORD_RESET_SEGMENT)
		)
	} catch {
		return false
	}
}
