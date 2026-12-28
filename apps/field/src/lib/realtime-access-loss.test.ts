import { SESSION_REVOKED_ERROR_CODE } from '@faufil/domain'

import { realtimeAccessLoss } from './realtime-access-loss'

describe('realtimeAccessLoss', () => {
	it('runs the wipe for a revoked session', () => {
		const error = { data: { code: 'UNAUTHORIZED', sessionRevokedCode: SESSION_REVOKED_ERROR_CODE } }
		expect(realtimeAccessLoss(error)).toBe('session-revoked')
	})

	it('leaves the Operation when no longer a member', () => {
		expect(realtimeAccessLoss({ data: { code: 'FORBIDDEN' } })).toBe('left-operation')
	})

	it('does nothing for any other error', () => {
		expect(realtimeAccessLoss({ data: { code: 'INTERNAL_SERVER_ERROR' } })).toBeNull()
		expect(realtimeAccessLoss(new Error('network'))).toBeNull()
		expect(realtimeAccessLoss(null)).toBeNull()
	})
})
