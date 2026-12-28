import { TRIAL_INVITATION_LIMIT_MESSAGE } from '@faufil/domain'
import { TRPCClientError } from '@trpc/client'
import { describe, expect, it } from 'vitest'

import { classifyActionError } from '@/pages/operation-workspace/add-people/action-error'
import { resolveErrorToastKey } from './query-error-handling'

// The trial quota of invitation emails, refused by the server as TOO_MANY_REQUESTS.
function quotaError() {
	return TRPCClientError.from({
		error: {
			message: TRIAL_INVITATION_LIMIT_MESSAGE,
			code: -32029,
			data: { code: 'TOO_MANY_REQUESTS' },
		},
	})
}

describe('trial invitation email quota', () => {
	it('is the `quota` failure of a line in « Ajouter des personnes »', () => {
		expect(classifyActionError(quotaError())).toBe('quota')
	})

	it('gets its own toast when inviting a member of the Organisation', () => {
		expect(resolveErrorToastKey(undefined, 'common.error', quotaError())).toBe(
			'common.trialInvitationLimit',
		)
	})

	it('leaves the other toasts as they were', () => {
		expect(resolveErrorToastKey('FORBIDDEN', 'common.error', new Error('nope'))).toBe(
			'common.insufficientRole',
		)
		expect(resolveErrorToastKey(undefined, 'common.error', new Error('constructor'))).toBe(
			'common.error',
		)
	})
})
