import { isSessionRevokedError } from '@faufil/domain'

import { recordSessionRevoked } from './session-revocation-store'

// The server ends `realtime.subscribeField` once access is gone, and tRPC does not
// reconnect on these codes. What the app does then: a revoked session runs the usual wipe,
// a person no longer in the Operation leaves it. Anything else is left to the
// stream's own retries.
export type RealtimeAccessLoss = 'session-revoked' | 'left-operation' | null

export function realtimeAccessLoss(error: unknown): RealtimeAccessLoss {
	if (isSessionRevokedError(error)) return 'session-revoked'
	const code = (error as { data?: { code?: unknown } } | null)?.data?.code
	return code === 'FORBIDDEN' ? 'left-operation' : null
}

export function onRealtimeStreamError(error: unknown, onLeftOperation?: () => void): void {
	const loss = realtimeAccessLoss(error)
	if (loss === 'session-revoked') recordSessionRevoked()
	if (loss === 'left-operation') onLeftOperation?.()
}
