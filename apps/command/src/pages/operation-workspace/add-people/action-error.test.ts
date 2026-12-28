import { INVITATION_EMAIL_FAILED_MESSAGE, TRIAL_PARTICIPANT_LIMIT_MESSAGE } from '@faufil/domain'
import { TRPCClientError } from '@trpc/client'
import { describe, expect, it } from 'vitest'

import { classifyActionError } from './action-error'

function trpcError(code: string, message: string) {
	return TRPCClientError.from({ error: { message, code: -32600, data: { code } } })
}

describe('classifyActionError', () => {
	it.each([
		['FORBIDDEN', TRIAL_PARTICIPANT_LIMIT_MESSAGE, 'trialLimit'],
		['INTERNAL_SERVER_ERROR', INVITATION_EMAIL_FAILED_MESSAGE, 'sendFailed'],
		['BAD_REQUEST', 'An Agent cannot be invited', 'refused'],
		['CONFLICT', 'User is already a member', 'stale'],
		['CONFLICT', 'This address is already in the Operation', 'stale'],
		['BAD_REQUEST', 'Invitation is no longer pending', 'stale'],
		['NOT_FOUND', 'NOT_FOUND', 'stale'],
		['FORBIDDEN', 'FORBIDDEN', 'forbidden'],
		['INTERNAL_SERVER_ERROR', 'boom', 'other'],
	])('%s « %s » → %s', (code, message, outcome) => {
		expect(classifyActionError(trpcError(code, message))).toBe(outcome)
	})

	it('no answer from the server is « Pas de connexion »', () => {
		expect(classifyActionError(new TypeError('Failed to fetch'))).toBe('offline')
		expect(classifyActionError(new TRPCClientError('Failed to fetch'))).toBe('offline')
	})
})
