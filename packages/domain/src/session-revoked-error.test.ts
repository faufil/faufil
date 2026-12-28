import { describe, expect, it } from 'vitest'

import { isSessionRevokedError } from './session'

// The client-side predicate that was assumed to
// already exist (the server half shipped first — `errorFormatter` stamping
// `data.sessionRevokedCode` — but not this reader). Mirrors the shape
// `mutationError.data` actually carries on a `TRPCClientError`: whatever
// `errorFormatter` puts on `shape.data` reaches the client verbatim as `error.data`
// (see DeleteAccountSheet.tsx's own `lastAdminOrganizations` read for the same pattern).

describe('isSessionRevokedError', () => {
	it('recognises a SESSION_REVOKED tRPC error by its data payload', () => {
		const error = { data: { sessionRevokedCode: 'SESSION_REVOKED' } }
		expect(isSessionRevokedError(error)).toBe(true)
	})

	it('does not mistake an ordinary UNAUTHORIZED (expired session) for a revocation', () => {
		const error = { data: { code: 'UNAUTHORIZED', httpStatus: 401 } }
		expect(isSessionRevokedError(error)).toBe(false)
	})

	it('is false for an unrelated error shape', () => {
		expect(isSessionRevokedError(new Error('network down'))).toBe(false)
		expect(isSessionRevokedError(null)).toBe(false)
		expect(isSessionRevokedError(undefined)).toBe(false)
		expect(isSessionRevokedError('SESSION_REVOKED')).toBe(false)
	})

	it('is false for a LastAdminCause-shaped error — the other client-rendered payload on this channel', () => {
		const error = { data: { lastAdminCode: 'LAST_ADMIN', lastAdminOrganizations: [] } }
		expect(isSessionRevokedError(error)).toBe(false)
	})
})
