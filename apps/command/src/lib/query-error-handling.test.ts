import {
	ORGANIZATION_DELETION_BLOCKED_BY_SAFETY,
	TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE,
	TRIAL_PARTICIPANT_LIMIT_MESSAGE,
} from '@faufil/domain'
import { TRPCClientError } from '@trpc/client'
import { describe, expect, it } from 'vitest'

import {
	getTrpcErrorCode,
	resolveErrorToastKey,
	shouldSuppressErrorToast,
} from './query-error-handling'

function trpcError(code: string) {
	return new TRPCClientError('failed', {
		result: { error: { code: -32600, message: 'failed', data: { code } } } as never,
	})
}

describe('getTrpcErrorCode', () => {
	it('reads the code off a TRPCClientError', () => {
		expect(getTrpcErrorCode(trpcError('FORBIDDEN'))).toBe('FORBIDDEN')
		expect(getTrpcErrorCode(trpcError('UNAUTHORIZED'))).toBe('UNAUTHORIZED')
		expect(getTrpcErrorCode(trpcError('NOT_FOUND'))).toBe('NOT_FOUND')
	})

	it('returns undefined for a plain Error (network failure, TypeError, ...)', () => {
		expect(getTrpcErrorCode(new TypeError('Failed to fetch'))).toBeUndefined()
	})

	it('returns undefined for a non-Error value', () => {
		expect(getTrpcErrorCode('boom')).toBeUndefined()
		expect(getTrpcErrorCode(undefined)).toBeUndefined()
	})

	it('returns undefined for a tRPC code this app does not branch on', () => {
		expect(getTrpcErrorCode(trpcError('BAD_REQUEST'))).toBeUndefined()
	})
})

describe('resolveErrorToastKey', () => {
	it('gives FORBIDDEN its own key regardless of the fallback', () => {
		expect(resolveErrorToastKey('FORBIDDEN', 'common.queryError')).toBe('common.insufficientRole')
		expect(resolveErrorToastKey('FORBIDDEN', 'common.mutationError')).toBe(
			'common.insufficientRole',
		)
	})

	it('names the Essai participant limit instead of "no rights"', () => {
		expect(
			resolveErrorToastKey(
				'FORBIDDEN',
				'common.mutationError',
				new Error(TRIAL_PARTICIPANT_LIMIT_MESSAGE),
			),
		).toBe('common.trialParticipantLimit')
		expect(resolveErrorToastKey('FORBIDDEN', 'common.mutationError', new Error('nope'))).toBe(
			'common.insufficientRole',
		)
	})

	it('explains the one-Operation-at-a-time trial rule instead of "no rights"', () => {
		expect(
			resolveErrorToastKey(
				'FORBIDDEN',
				'common.mutationError',
				new Error(TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE),
			),
		).toBe('common.trialOneOperationAtATime')
	})

	it('names the safety follow-up that blocks an Organization deletion', () => {
		expect(
			resolveErrorToastKey(
				undefined,
				'common.mutationError',
				new Error(ORGANIZATION_DELETION_BLOCKED_BY_SAFETY),
			),
		).toBe('organizations.danger.safetyFollowUp')
	})

	it('falls back to the caller-provided key for every other code', () => {
		expect(resolveErrorToastKey('NOT_FOUND', 'common.queryError')).toBe('common.queryError')
		expect(resolveErrorToastKey(undefined, 'common.mutationError')).toBe('common.mutationError')
	})
})

// `operation.enterWorkspace` used to fire a "Rôle insuffisant" toast on
// every single Operation visit by an Organization Admin who isn't a member of
// it, because a silent/best-effort mutation still hit main.tsx's global
// fallback. This is the opt-out that fixes it.
describe('shouldSuppressErrorToast', () => {
	it('suppresses when the mutation opted out via meta', () => {
		expect(shouldSuppressErrorToast({ suppressErrorToast: true })).toBe(true)
	})

	it('does not suppress by default', () => {
		expect(shouldSuppressErrorToast(undefined)).toBe(false)
		expect(shouldSuppressErrorToast({})).toBe(false)
		expect(shouldSuppressErrorToast({ suppressErrorToast: false })).toBe(false)
	})

	it('only honors the literal `true` value, not any truthy one', () => {
		expect(shouldSuppressErrorToast({ suppressErrorToast: 'yes' })).toBe(false)
	})
})
