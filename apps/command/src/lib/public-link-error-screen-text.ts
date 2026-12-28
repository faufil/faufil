import type { PublicLinkExchangeErrorCode } from './public-link-exchange'

// Split out of public-operation-page.tsx (file-size ratchet) rather
// than inlined: a pure code-to-copy mapping, easiest to keep correct as its
// own tested unit.
export function publicLinkErrorScreenText(code: PublicLinkExchangeErrorCode): {
	title: string
	body: string
} {
	if (code === 'OPERATION_CLOSED') {
		return {
			title: 'publicOperation.operationClosedTitle',
			body: 'publicOperation.operationClosedBody',
		}
	}
	if (code === 'SIGNED_IN') {
		return { title: 'publicOperation.signedInTitle', body: 'publicOperation.signedInBody' }
	}
	// NETWORK_ERROR gets its own copy: unlike INVALID_LINK/RATE_LIMITED/
	// EXCHANGE_FAILED (genuine link problems), a rejected `getSession()` says
	// nothing about the link itself — "may have been revoked" would be actively
	// wrong for what's really a transient outage.
	if (code === 'NETWORK_ERROR') {
		return { title: 'publicOperation.loadErrorTitle', body: 'publicOperation.loadErrorBody' }
	}
	// INVALID_LINK, RATE_LIMITED and EXCHANGE_FAILED share this generic screen —
	// none of them is actionable differently from a visitor's seat, and each
	// gets an explicit screen, never a raw error.
	return { title: 'publicOperation.invalidLinkTitle', body: 'publicOperation.invalidLinkBody' }
}
