// The first-run `/setup` wizard is public, so on a fresh self-hosted instance the
// first visitor would become Admin and Instance Manager. The wizard now asks for a token
// that only someone with access to the server knows: `FAUFIL_SETUP_TOKEN`, or, when that is
// empty, a random token generated once per API process and printed in its log.
//
// One API process holds one generated token. Several replicas would each print their own,
// hence the variable for that case (documented in docs/deploy/hardening-self-hosted.md).
import { randomBytes, timingSafeEqual } from 'node:crypto'

import { serverConfig } from '@faufil/domain'

let generated: string | undefined

export function setupToken(): string {
	const configured = serverConfig().setupToken
	if (configured) return configured
	generated ??= randomBytes(24).toString('base64url')
	return generated
}

export function isSetupTokenGenerated(): boolean {
	return !serverConfig().setupToken
}

export function matchesSetupToken(presented: string): boolean {
	const expected = Buffer.from(setupToken())
	const actual = Buffer.from(presented)
	return actual.length === expected.length && timingSafeEqual(actual, expected)
}

// The link the log shows: the token rides in the fragment, which the browser never sends,
// so it stays out of reverse-proxy access logs. The setup page reads it from there.
export function setupLink(origin: string, token: string): string {
	return `${origin.replace(/\/$/, '')}/setup#token=${encodeURIComponent(token)}`
}
