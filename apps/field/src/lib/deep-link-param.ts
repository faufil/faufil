// Shared by the three deep-link hooks (useOperationJoinLinkDeepLink,
// useMagicLinkDeepLink, useResetPasswordDeepLink) — a bare `decodeURIComponent`
// throws on an invalid escape sequence, and the Android intent these three
// listen on is exported and `BROWSABLE`: any other app on the phone, or a
// link opened in a browser, can hand this a `faufil://join?id=%` and crash the
// whole app at bundle evaluation, with the phone possibly sitting in a pocket
// mid-operation. A caller of this helper never sees that exception — an
// undecodable or missing value both come back as `'malformed'`, so "the link
// matches our scheme but carries nothing usable" is one outcome, not one crash
// and one silent no-op.

export type DeepLinkParamResult = { status: 'ok'; value: string } | { status: 'malformed' }

export function extractDeepLinkParam(url: string, paramName: string): DeepLinkParamResult {
	const match = url.match(new RegExp(`[?&]${paramName}=([^&]*)`))
	// A non-empty match can never decode to an empty string — decoding only ever
	// collapses a `%XX` triplet down to the one character it encodes, never to
	// nothing — so there is no second emptiness check to make after this one.
	if (!match || match[1].length === 0) return { status: 'malformed' }
	try {
		return { status: 'ok', value: decodeURIComponent(match[1]) }
	} catch {
		return { status: 'malformed' }
	}
}
