import { OPERATION_JOIN_LINK_DEEP_LINK, UNIVERSAL_LINK_DOMAIN } from './auth'

// The API a link without a server address belongs to. A QR code made on this
// instance stays exactly what it was before the address was added, so every printed
// poster and every installed App Terrain keeps working unchanged.
export const PROJECT_API_URL = 'https://api.faufil.app' as const

// The `https://` Universal Link/App Link counterpart, opened when the QR/poster is
// scanned by a phone's camera app rather than tapped inside App Terrain itself. Same
// UNIVERSAL_LINK_DOMAIN as the magic-link flow, with its own `/join` path, listed in
// universal-link/.well-known/apple-app-site-association and Android's intent-filter. The
// one place that builds the URL: the QR side (apps/command's Operation Join Links screen)
// and the parsing side (App Terrain, parseOperationJoinLink below) both derive from it.
//
// A link made on another server carries that server's API address, so a
// phone set on faufil.app finds the Operation. The address sits after the `#`: a
// browser never sends it to field.faufil.org when the app isn't installed. The `&`
// before the `#` is for versions already installed, whose reading of `id` stops at
// the first `&`; without it they would read `<id>#server=…` as the id.
export function buildOperationJoinLinkUrl(joinLinkId: string, serverUrl?: string | null): string {
	const base = `https://${UNIVERSAL_LINK_DOMAIN}/join?id=${joinLinkId}`
	const server = serverUrl?.trim().replace(/\/+$/, '')
	if (!server || server === PROJECT_API_URL || isLoopbackUrl(server)) return base
	return `${base}&#server=${encodeURIComponent(server)}`
}

// A phone can never reach the coordinator's own machine: a dev API on localhost is left
// out of the link rather than sending the phone to an address that cannot answer.
function isLoopbackUrl(url: string): boolean {
	const host = url.match(/^[a-z]+:\/\/(\[[^\]]*\]|[^/:?#]+)/i)?.[1]?.toLowerCase()
	return host === 'localhost' || host === '[::1]' || /^127\./.test(host ?? '')
}

export type ParsedOperationJoinLink =
	| { status: 'ok'; joinLinkId: string; serverUrl: string | null }
	| { status: 'malformed' }

// Reads the three shapes a join link takes: the Universal Link with or without a
// server address, and the `faufil://join` custom scheme. Returns null for a URL that
// belongs to another flow (not an error), `malformed` when the id is missing or
// undecodable, or when a `server=` is present but empty or undecodable (never
// throws on a bad escape sequence). Whether the address itself is acceptable is the
// app's call, not this parser's.
export function parseOperationJoinLink(url: string): ParsedOperationJoinLink | null {
	const isCustomScheme = url.startsWith(OPERATION_JOIN_LINK_DEEP_LINK)
	const isUniversalLink = url.startsWith(`https://${UNIVERSAL_LINK_DOMAIN}/join`)
	if (!isCustomScheme && !isUniversalLink) return null
	const hashIndex = url.indexOf('#')
	const query = hashIndex < 0 ? url : url.slice(0, hashIndex)
	const fragment = hashIndex < 0 ? '' : url.slice(hashIndex + 1)
	const joinLinkId = decodeParam(query.match(/[?&]id=([^&]*)/))
	if (!joinLinkId) return { status: 'malformed' }
	const serverMatch = fragment.match(/(?:^|&)server=([^&]*)/)
	if (!serverMatch) return { status: 'ok', joinLinkId, serverUrl: null }
	const serverUrl = decodeParam(serverMatch)
	return serverUrl ? { status: 'ok', joinLinkId, serverUrl } : { status: 'malformed' }
}

function decodeParam(match: RegExpMatchArray | null): string | null {
	if (!match || match[1].length === 0) return null
	try {
		return decodeURIComponent(match[1])
	} catch {
		return null
	}
}
