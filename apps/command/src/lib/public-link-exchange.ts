// The client half of the pre-authentication exchange behind
// a public demo-Operation link. The server half (apps/api/src/
// operation-public-link-exchange.ts) mints a normal Better Auth
// session for the link's service account and forwards its `set-cookie`; this
// is a bespoke `fetch`, not a tRPC call, because the exchange must run
// *before* any session exists, same as apps/api/src/join-account.ts's route.
import { API_URL } from './runtime-config'
export type PublicLinkExchangeErrorCode =
	| 'INVALID_LINK'
	| 'RATE_LIMITED'
	| 'OPERATION_CLOSED'
	| 'EXCHANGE_FAILED'
	// Signed in with an account that isn't a member of the Operation.
	| 'SIGNED_IN'
	| 'NETWORK_ERROR'

export type PublicLinkExchangeResult =
	| { status: 'ok' }
	| { status: 'error'; code: PublicLinkExchangeErrorCode }

export async function exchangePublicLink(
	operationId: string,
	secret: string,
): Promise<PublicLinkExchangeResult> {
	let response: Response
	try {
		response = await fetch(`${API_URL}/api/operation-public-link/exchange`, {
			method: 'POST',
			credentials: 'include',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ operationId, secret }),
		})
	} catch {
		return { status: 'error', code: 'NETWORK_ERROR' }
	}

	if (response.ok) return { status: 'ok' }

	const body: unknown = await response.json().catch(() => null)
	const code =
		body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
			? body.error
			: null
	switch (code) {
		case 'INVALID_LINK':
		case 'RATE_LIMITED':
		case 'OPERATION_CLOSED':
		case 'EXCHANGE_FAILED':
		case 'SIGNED_IN':
			return { status: 'error', code }
		default:
			return { status: 'error', code: 'EXCHANGE_FAILED' }
	}
}
